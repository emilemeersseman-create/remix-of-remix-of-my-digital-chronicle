import { useSyncExternalStore } from "react";
import { mouthOpening, type Word } from "@/lib/mouth";
import { languageOf, selectFemaleVoice, speechChunks, spokenText, stripLedger } from "@/lib/speech";

// One shared narrator for the whole app, using the browser's own voices.
// It never calls an AI service, so reading aloud costs no credits.

const SETTINGS_KEY = "chronicle.narrator.v1";

export interface NarratorSettings {
  auto: boolean;
  /** The chosen voice for English, and the one for Dutch. */
  voice: string | null;
  voiceNl: string | null;
  rate: number;
}

interface NarratorState extends NarratorSettings {
  speakingId: string | null;
  error: { id: string; text: string } | null;
  voices: SpeechSynthesisVoice[];
}

const DEFAULTS: NarratorSettings = { auto: true, voice: null, voiceNl: null, rate: 0.95 };
const SERVER_STATE: NarratorState = { ...DEFAULTS, speakingId: null, error: null, voices: [] };

const supported = () => typeof window !== "undefined" && "speechSynthesis" in window;

function loadSettings(): NarratorSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return {
      auto: typeof saved.auto === "boolean" ? saved.auto : DEFAULTS.auto,
      voice: typeof saved.voice === "string" ? saved.voice : DEFAULTS.voice,
      voiceNl: typeof saved.voiceNl === "string" ? saved.voiceNl : DEFAULTS.voiceNl,
      rate: typeof saved.rate === "number" ? saved.rate : DEFAULTS.rate,
    };
  } catch {
    return DEFAULTS;
  }
}

let state: NarratorState = SERVER_STATE;
let started = false;
let run = 0;
// Held so the browser doesn't garbage-collect utterances before they finish.
let queue: SpeechSynthesisUtterance[] = [];
const listeners = new Set<() => void>();
// What is heard right now, for the moving mouth. Read many times a second, so not part of the state.
let soundSince: number | null = null;
let word: Word | null = null;

function silence() {
  soundSince = null;
  word = null;
}

function set(patch: Partial<NarratorState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  set(loadSettings());
  if (!supported()) return;
  const refresh = () => set({ voices: window.speechSynthesis.getVoices() });
  window.speechSynthesis.addEventListener?.("voiceschanged", refresh);
  refresh();
}

/** Voices load in the background, so the first read may have to wait for them. */
async function voicesReady(): Promise<SpeechSynthesisVoice[]> {
  for (let i = 0; i < 20; i++) {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) return voices;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return [];
}

export const narrator = {
  stop() {
    run++;
    queue = [];
    silence();
    if (supported()) window.speechSynthesis.cancel();
    if (state.speakingId) set({ speakingId: null });
  },

  async play(id: string, markdown: string) {
    start();
    if (!supported()) {
      set({ error: { id, text: "Read-aloud is not supported by this browser." } });
      return;
    }
    const wasSpeaking = window.speechSynthesis.speaking;
    narrator.stop();
    const current = run;
    set({ speakingId: id, error: null });

    const voices = await voicesReady();
    // Some browsers drop speech that starts in the same moment as a cancel.
    if (wasSpeaking) await new Promise((resolve) => setTimeout(resolve, 60));
    if (current !== run) return;

    const fail = (text: string) => {
      narrator.stop();
      set({ error: { id, text } });
    };
    const text = spokenText(stripLedger(markdown));
    const english = selectFemaleVoice(voices, state.voice);
    // Without a Dutch voice, an English one still reads the text, though with an accent.
    const voice =
      languageOf(text) === "nl" ? (selectFemaleVoice(voices, state.voiceNl, "nl") ?? english) : english;
    if (!voice) {
      fail(
        "No suitable female voice is available. Open the app in Microsoft Edge on your computer.",
      );
      return;
    }
    queue = speechChunks(text).map((chunk) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = state.rate;
      utterance.onstart = () => {
        if (current !== run) return;
        soundSince = performance.now();
        word = null;
      };
      utterance.onboundary = (event) => {
        if (current !== run || event.name === "sentence") return;
        const letters = /^[\p{L}\p{N}'’]+/u.exec(chunk.slice(event.charIndex))?.[0].length ?? 0;
        if (letters) word = { at: performance.now(), letters };
      };
      utterance.onend = () => {
        if (current === run) silence();
      };
      utterance.onerror = (event) => {
        if (current !== run || event.error === "interrupted" || event.error === "canceled") return;
        fail(
          event.error === "not-allowed"
            ? "Your browser blocked automatic reading. Press the speaker button to start it."
            : "Playback failed. Please try again.",
        );
      };
      return utterance;
    });
    const last = queue.at(-1);
    if (!last) {
      set({ speakingId: null });
      return;
    }
    last.onend = () => {
      if (current !== run) return;
      queue = [];
      silence();
      set({ speakingId: null });
    };
    for (const utterance of queue) window.speechSynthesis.speak(utterance);
  },

  /** How far the narrator's mouth is open at this moment, from 0 to 1. */
  mouth: () => mouthOpening(performance.now(), soundSince, word, state.rate),

  /** Read a newly written message, if the player has automatic reading on. */
  autoRead(id: string, markdown: string) {
    start();
    if (state.auto) void narrator.play(id, markdown);
  },

  configure(patch: Partial<NarratorSettings>) {
    set(patch);
    try {
      const { auto, voice, voiceNl, rate } = state;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ auto, voice, voiceNl, rate }));
    } catch {
      /* The choice still applies until the page is closed. */
    }
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

export function useNarrator<T>(select: (state: NarratorState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(SERVER_STATE),
  );
}
