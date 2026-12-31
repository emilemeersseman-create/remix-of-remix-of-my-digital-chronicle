import { useSyncExternalStore } from "react";
import { castVoices, chosenVoice, type Role } from "@/lib/cast";
import { BROWSER_SOUND } from "@/lib/delivery";
import { mouthOpening, type Word } from "@/lib/mouth";
import {
  isOwn,
  loadOwnVoices,
  ownLoudness,
  speakOwn,
  type OwnVoice,
  type Spoken,
} from "@/lib/own-voices";
import { faceFor, toneOf } from "@/lib/feelings";
import { deliveriesOf, readPieces, signQuotes } from "@/lib/speakers";
import {
  languageOf,
  selectFemaleVoice,
  speechChunks,
  spokenText,
  stripLedger,
  voicesOf,
  type Gender,
  type Language,
} from "@/lib/speech";
import type { Delivery, FaceMood, Speaker } from "@/lib/types";

// One shared narrator for the whole app, using the browser's voices and, if the
// player switched them on, the player's own (own-voices.ts).
// It never calls an AI service, so reading aloud costs no credits.

const SETTINGS_KEY = "chronicle.narrator.v1";

export interface NarratorSettings {
  auto: boolean;
  /** The chosen voice for English, and the one for Dutch. */
  voice: string | null;
  voiceNl: string | null;
  rate: number;
  /** Characters say their own lines, each in their own voice. */
  cast: boolean;
  /** Whisper, shout and scream where the story says so. */
  acted: boolean;
  /** Look for the player's own voices on this computer. */
  ownVoices: boolean;
}

interface NarratorState extends NarratorSettings {
  speakingId: string | null;
  /** The character who is speaking now, or null while the narrator reads. */
  speaker: string | null;
  /** The passage that is heard now, for subtitles. */
  saying: string | null;
  /** The feeling in what is heard now, for the face of whoever speaks. */
  feeling: FaceMood | null;
  error: { id: string; text: string } | null;
  voices: SpeechSynthesisVoice[];
  /** Whether the player's own voices were found. */
  ownStatus: "off" | "searching" | "ready" | "missing";
  /** Who reads: a woman or a man, and the voice chosen for the character who narrates. */
  reader: { gender: Gender; voice?: string };
}

const DEFAULTS: NarratorSettings = {
  auto: true,
  voice: null,
  voiceNl: null,
  rate: 0.95,
  cast: true,
  acted: true,
  ownVoices: false,
};
const SERVER_STATE: NarratorState = {
  ...DEFAULTS,
  speakingId: null,
  speaker: null,
  saying: null,
  feeling: null,
  error: null,
  voices: [],
  ownStatus: "off",
  reader: { gender: "woman" },
};

const supported = () => typeof window !== "undefined" && "speechSynthesis" in window;

function loadSettings(): NarratorSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return {
      auto: typeof saved.auto === "boolean" ? saved.auto : DEFAULTS.auto,
      voice: typeof saved.voice === "string" ? saved.voice : DEFAULTS.voice,
      voiceNl: typeof saved.voiceNl === "string" ? saved.voiceNl : DEFAULTS.voiceNl,
      rate: typeof saved.rate === "number" ? saved.rate : DEFAULTS.rate,
      cast: typeof saved.cast === "boolean" ? saved.cast : DEFAULTS.cast,
      acted: typeof saved.acted === "boolean" ? saved.acted : DEFAULTS.acted,
      ownVoices: saved.ownVoices === true,
    };
  } catch {
    return DEFAULTS;
  }
}

let state: NarratorState = SERVER_STATE;
let started = false;
let run = 0;
/** Whose voice reads: the narrator is a woman, but a character who narrates may be a man. */
let gender: Gender = "woman";
/** The voice chosen for the character who narrates. */
let own: string | undefined;
/** Everyone who speaks in the open campaign. */
let rolesFor: ((newest: Speaker[]) => Role[]) | null = null;
let nameOf = (name: string) => name;
/** Waits for a voice that stays silent, or for the next try. */
let watch: ReturnType<typeof setTimeout> | undefined;
// Held so the browser doesn't garbage-collect utterances before they finish.
let queue: SpeechSynthesisUtterance[] = [];
const listeners = new Set<() => void>();
// What is heard right now, for the moving mouth. Read many times a second, so not part of the state.
let soundSince: number | null = null;
let word: Word | null = null;
/** The letter of the passage that was heard last, and when. */
let reached: { letter: number; at: number } | null = null;
/** Letters per second at the normal speed, about, for voices that don't say where they are. */
const LETTERS = 14.5;
/** The player's own voices, when their program is running. */
let ownVoices: OwnVoice[] = [];
/** What an own voice is saying, and the next part, asked for in advance. */
let spoken: { part: Part; speech: Spoken }[] = [];
let ownSpeaking = false;

function hushOwn() {
  ownSpeaking = false;
  for (const { speech } of spoken) speech.stop();
  spoken = [];
}

function silence() {
  ownSpeaking = false;
  soundSince = null;
  word = null;
  reached = null;
}

function set(patch: Partial<NarratorState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  set(loadSettings());
  if (state.ownVoices) void findOwn();
  if (!supported()) return;
  window.speechSynthesis.addEventListener?.("voiceschanged", refresh);
  refresh();
}

function refresh() {
  set({ voices: [...(supported() ? window.speechSynthesis.getVoices() : []), ...ownVoices] });
}

/** Look for the player's own voices. The first time, the browser asks the player's permission. */
async function findOwn(patience = 60_000) {
  if (state.ownStatus !== "ready") set({ ownStatus: "searching" });
  const found = await loadOwnVoices(AbortSignal.timeout(patience)).catch(() => []);
  if (!state.ownVoices) return;
  ownVoices = found;
  set({ ownStatus: found.length > 0 ? "ready" : "missing" });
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

/** The chosen voice, then the ones to fall back on: another natural voice, and one that needs no internet. */
function helpers(
  voices: SpeechSynthesisVoice[],
  chosen: SpeechSynthesisVoice,
  language: Language,
): SpeechSynthesisVoice[] {
  const others = voicesOf(voices, language, gender).filter((v) => v !== chosen && !isOwn(v));
  const offline = others.find((v) => v.localService);
  return [...new Set([chosen, others[0], offline])].filter((v) => v !== undefined);
}

/** A piece of the text, with the voices that may read it, best first. */
interface Part {
  text: string;
  voices: SpeechSynthesisVoice[];
  pitch: number;
  /** How it is said, when that is not in a normal voice. */
  say?: Delivery;
  speaker: string | null;
  feeling: FaceMood | null;
}

/** Waiting times before the same voice is tried again. */
const RETRIES = [250, 1200];
/** Online voices sometimes never start, and don't report that either. */
const TOO_QUIET = 10_000;
/** The program with the own voices loads a language the first time it is used. */
const OWN_TOO_QUIET = 45_000;
/** How many lines for own voices are made before their turn. */
const PREPARED = 2;

/**
 * Read the parts one after another. Edge's natural voices come over the
 * internet and now and then drop out, so a part that fails is picked up again
 * at the last word heard, first with the same voice and then with another.
 */
function speak(
  parts: Part[],
  current: number,
  fail: (text: string) => void,
) {
  let left = parts;
  let failures = 0;
  let round = 0;
  /** Voices that were given up on. */
  const lost = new Set<SpeechSynthesisVoice>();
  const voiceFor = (part: Part) => part.voices.find((v) => !lost.has(v)) ?? part.voices[0];

  const showSpeaker = ({ speaker, feeling, text }: Part) => {
    reached = { letter: 0, at: performance.now() };
    if (state.speaker !== speaker || state.feeling !== feeling || state.saying !== text)
      set({ speaker, feeling, saying: text });
  };

  const begin = () => {
    const mine = ++round;
    const active = () => current === run && mine === round;
    let heard = 0;
    clearTimeout(watch);

    const trouble = (code: string) => {
      if (!active()) return;
      round++;
      clearTimeout(watch);
      silence();
      hushOwn();
      queue = [];
      if (supported()) window.speechSynthesis.cancel();
      console.error("reading aloud stopped:", code, voiceFor(left[0]).name);
      if (code === "not-allowed")
        return fail(
          "Your browser blocked automatic reading. Press the speaker button to start it.",
        );
      left = [{ ...left[0], text: left[0].text.slice(heard) }, ...left.slice(1)];
      const ownFailed = isOwn(voiceFor(left[0]));
      // Their program was closed, most likely: go on with another voice at once.
      if (ownFailed) failures = RETRIES.length;
      let wait = RETRIES[failures++];
      if (wait === undefined) {
        lost.add(voiceFor(left[0]));
        if (left[0].voices.every((v) => lost.has(v)))
          return fail(
            ownFailed
              ? "Your own voice did not answer. Start the voices on this computer and try again."
              : `The voice stopped (${code}). Check your internet connection and try again, or choose another voice in the Narrator menu.`,
          );
        failures = ownFailed ? 0 : RETRIES.length;
        wait = RETRIES[0];
      }
      watch = setTimeout(() => current === run && begin(), wait);
    };
    const listenFor = () => {
      clearTimeout(watch);
      watch = setTimeout(
        () => trouble("no sound"),
        isOwn(voiceFor(left[0])) ? OWN_TOO_QUIET : TOO_QUIET,
      );
    };
    const next = () => {
      silence();
      failures = 0;
      heard = 0;
      left = left.slice(1);
      if (left.length > 0) return true;
      clearTimeout(watch);
      queue = [];
      set({ speakingId: null, speaker: null, saying: null, feeling: null });
      return false;
    };

    const ask = (part: Part): Spoken | null => {
      const voice = voiceFor(part);
      if (!isOwn(voice)) return null;
      const ready = spoken.find((s) => s.part === part);
      if (ready) return ready.speech;
      const speech = speakOwn(part.text, voice, state.rate, part.say);
      spoken.push({ part, speech });
      return speech;
    };
    /** Have the next lines for own voices made now, also while another voice still speaks. */
    const prepare = (parts: Part[]) =>
      parts.filter((part) => isOwn(voiceFor(part))).slice(0, PREPARED).forEach(ask);

    const ownPart = left.findIndex((part) => isOwn(voiceFor(part)));
    if (ownPart === 0) {
      const [part, ...following] = left;
      listenFor();
      ask(part)!
        .play(() => {
          if (!active()) return;
          clearTimeout(watch);
          ownSpeaking = true;
          showSpeaker(part);
          prepare(following);
        })
        .then(
          () => {
            if (!active()) return;
            spoken = spoken.filter((s) => s.part !== part);
            if (next()) begin();
          },
          (error: unknown) => trouble(error instanceof Error ? error.message : "own-voice-failed"),
        );
      return;
    }

    // The browser reads until the first part for an own voice.
    queue = (ownPart < 0 ? left : left.slice(0, ownPart)).map((part, i, all) => {
      const utterance = new SpeechSynthesisUtterance(part.text);
      utterance.voice = voiceFor(part);
      utterance.lang = utterance.voice.lang;
      const sound = BROWSER_SOUND[part.say ?? "normal"];
      utterance.pitch = part.pitch * sound.pitch;
      utterance.rate = state.rate * sound.rate;
      utterance.volume = sound.volume;
      utterance.onstart = () => {
        if (!active()) return;
        clearTimeout(watch);
        soundSince = performance.now();
        word = null;
        showSpeaker(part);
      };
      utterance.onboundary = (event) => {
        if (!active() || event.name === "sentence") return;
        const letters = /^[\p{L}\p{N}'’]+/u.exec(part.text.slice(event.charIndex))?.[0].length ?? 0;
        if (letters) {
          word = { at: performance.now(), letters };
          heard = event.charIndex;
          reached = { letter: heard, at: performance.now() };
        }
      };
      utterance.onend = () => {
        if (!active()) return;
        if (!next()) return;
        if (i < all.length - 1) listenFor();
        else begin();
      };
      utterance.onerror = (event) => {
        if (event.error !== "interrupted" && event.error !== "canceled") trouble(event.error);
      };
      return utterance;
    });
    listenFor();
    prepare(left);
    for (const utterance of queue) window.speechSynthesis.speak(utterance);
  };
  begin();
}

export const narrator = {
  stop() {
    run++;
    clearTimeout(watch);
    queue = [];
    silence();
    hushOwn();
    if (supported()) window.speechSynthesis.cancel();
    if (state.speakingId) set({ speakingId: null, speaker: null, saying: null, feeling: null });
  },

  async play(id: string, markdown: string, speakers: Speaker[] = []) {
    start();
    if (!supported()) {
      set({ error: { id, text: "Read-aloud is not supported by this browser." } });
      return;
    }
    const wasSpeaking = window.speechSynthesis.speaking;
    narrator.stop();
    const current = run;
    set({ speakingId: id, error: null });

    const browserVoices = await voicesReady();
    // The program with the own voices may have been started or closed in the meantime.
    if (state.ownVoices && state.ownStatus !== "searching") await findOwn(1500);
    const voices = [...browserVoices, ...ownVoices];
    // Some browsers drop speech that starts in the same moment as a cancel.
    if (wasSpeaking) await new Promise((resolve) => setTimeout(resolve, 60));
    if (current !== run) return;

    const fail = (text: string) => {
      narrator.stop();
      set({ error: { id, text } });
    };
    const told = deliveriesOf(markdown, speakers);
    const says = state.acted ? told : [];
    // When the narrator reads everything, only the lines said in another way are set apart.
    const apart = speakers
      .map((speaker, i) => ({ speaker, say: says[i], feeling: faceFor(told[i]) }))
      .filter(({ say }) => state.cast || say);
    const text = spokenText(stripLedger(signQuotes(markdown, apart.map((a) => a.speaker))));
    const best = (language: Language, preferred: string | null) => {
      const chosen = chosenVoice(voices, own, language);
      if (chosen) return chosen;
      return gender === "woman"
        ? selectFemaleVoice(voices, preferred, language)
        : voicesOf(voices, language, "man")[0];
    };
    const english = best("en", state.voice);
    // Without a Dutch voice, an English one still reads the text, though with an accent.
    const dutch = languageOf(text) === "nl" ? best("nl", state.voiceNl) : undefined;
    const voice = dutch ?? english;
    if (!voice) {
      fail(
        gender === "woman"
          ? "No suitable female voice is available. Open the app in Microsoft Edge on your computer."
          : "No suitable male voice is available. Open the app in Microsoft Edge on your computer.",
      );
      return;
    }
    const language = dutch ? "nl" : "en";
    const reading = helpers(voices, voice, language);
    const roles = state.cast && speakers.length > 0 ? (rolesFor?.(speakers) ?? []) : [];
    const cast = castVoices(roles, voices, language, voice);
    // The speakers of this reply are the last ones that were asked about, under their full names.
    const names = apart.map((a) => nameOf(a.speaker.name));
    const parts = readPieces(text).flatMap(({ text, speaker }): Part[] => {
      const name = speaker === null ? null : names[speaker];
      const theirs = name ? cast.get(name) : undefined;
      return speechChunks(text).map((chunk) => ({
        text: chunk,
        voices: theirs ? [...new Set([theirs.voice, ...reading])] : reading,
        pitch: theirs?.pitch ?? 1,
        say: speaker === null ? undefined : apart[speaker].say,
        speaker: theirs ? name : null,
        feeling: speaker === null ? toneOf(chunk) : apart[speaker].feeling,
      }));
    });
    if (parts.length === 0) {
      set({ speakingId: null });
      return;
    }
    speak(parts, current, fail);
  },

  /** Read with a woman's or a man's voice from now on, and with this one where it can read the language. */
  speakAs(next: Gender, voice?: string) {
    if (next === gender && voice === own) return;
    // A sample of the newly chosen voice may go on.
    if (state.speakingId !== "sample") narrator.stop();
    gender = next;
    own = voice;
    set({ reader: { gender, voice } });
  },

  /** Say who can speak in the open campaign, and under which full name. Null when none is open. */
  castWith(next: { roles: (newest: Speaker[]) => Role[]; fullName: (name: string) => string } | null) {
    rolesFor = next?.roles ?? null;
    nameOf = next?.fullName ?? ((name) => name);
  },

  /** Hear one voice, to choose it. */
  sample(voice: SpeechSynthesisVoice, text: string) {
    narrator.stop();
    set({ speakingId: "sample", error: null });
    speak([{ text, voices: [voice], pitch: 1, speaker: null, feeling: null }], run, (message) => {
      narrator.stop();
      set({ error: { id: "sample", text: message } });
    });
  },

  /** How far a mouth is open at this moment, from 0 to 1: the narrator's, or that of the character who speaks. */
  mouth: (whose: "narrator" | "character" = "narrator") => {
    if ((state.speaker !== null) !== (whose === "character")) return 0;
    if (ownSpeaking) return ownLoudness();
    return mouthOpening(performance.now(), soundSince, word, state.rate);
  },

  /** Which letter of `saying` is heard at this moment, about. Null between two passages. */
  letter: (): number | null =>
    reached && reached.letter + ((performance.now() - reached.at) / 1000) * LETTERS * state.rate,

  /** Read a newly written message, if the player has automatic reading on. */
  autoRead(id: string, markdown: string, speakers?: Speaker[]) {
    start();
    if (state.auto) void narrator.play(id, markdown, speakers);
  },

  /** Switch the player's own voices on or off. The first one then reads, until another is chosen. */
  async useOwn(on: boolean) {
    narrator.stop();
    narrator.configure({ ownVoices: on });
    if (!on) {
      ownVoices = [];
      set({ ownStatus: "off" });
      return refresh();
    }
    await findOwn();
    const first = (lang: string) => ownVoices.find((v) => v.lang.startsWith(lang))?.name;
    const known = (name: string | null) => ownVoices.some((v) => v.name === name);
    narrator.configure({
      voice: known(state.voice) ? state.voice : (first("en") ?? state.voice),
      voiceNl: known(state.voiceNl) ? state.voiceNl : (first("nl") ?? state.voiceNl),
    });
  },

  configure(patch: Partial<NarratorSettings>) {
    set(patch);
    try {
      const { auto, voice, voiceNl, rate, cast, acted, ownVoices } = state;
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ auto, voice, voiceNl, rate, cast, acted, ownVoices }),
      );
    } catch {
      /* The choice still applies until the page is closed. */
    }
  },
};

/** The state as it is now, for tests. */
export const narratorState = () => state;

/** Hear about every change in what the narrator does. */
export const onNarrator = subscribe;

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
