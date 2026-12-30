import { useSyncExternalStore } from "react";
import { narratorState, onNarrator } from "./narrator";
import { startLayer, type Playing } from "./sound-layers";
import type { Layer, Soundscape } from "./soundscape";
import { playTheme, type Theme } from "./theme";

// Soft background sound that follows the place and the weather, and the theme music of characters. Made by the browser: no AI, no downloads.

const KEY = "chronicle.sound.v1";

interface Settings {
  on: boolean;
  /** From 0 to 1. */
  volume: number;
  /** Theme music when someone important walks in. */
  music: boolean;
  /** From 0 to 1. */
  musicVolume: number;
}
interface State extends Settings {
  /** True while the browser waits for a first click before it allows sound. */
  waiting: boolean;
}

const SERVER: State = { on: true, volume: 0.5, music: true, musicVolume: 0.5, waiting: false };
/** How much is left of the sound while someone reads. */
const UNDER_VOICE = 0.4;
/** Seconds for one place to turn into another. */
const FADE = 3.5;
/** How much is left of a theme while someone reads. */
const THEME_UNDER_VOICE = 0.5;
/** Music of the place, which would clash with a theme. */
const MUSICAL: Layer[] = ["clubBeat", "slowMusic"];
/** Events are planned this far ahead, in seconds. Browsers slow timers down in hidden tabs. */
const AHEAD = 3;

interface Running {
  gain: GainNode;
  playing: Playing;
  planned: number;
}

let state: State = SERVER;
let started = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Where themes come out. */
let stage: GainNode | null = null;
let theme: { end: () => void; done: ReturnType<typeof setTimeout> } | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let wanted: Soundscape = {};
const running = new Map<Layer, Running>();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

const loudness = () =>
  state.on ? state.volume ** 1.6 * 1.6 * (narratorState().speakingId ? UNDER_VOICE : 1) : 0;

const themeLoudness = () =>
  state.musicVolume ** 1.6 * 1.5 * (narratorState().speakingId ? THEME_UNDER_VOICE : 1);

/** The sound of the page, made when it is first needed. */
function open(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    stage = ctx.createGain();
    stage.gain.value = 0;
    stage.connect(ctx.destination);
    ctx.onstatechange = () =>
      set({ waiting: ctx?.state === "suspended" && (state.on || state.music) });
  }
  return ctx;
}

function glide(param: AudioParam, to: number, seconds: number) {
  const now = ctx!.currentTime;
  param.cancelScheduledValues(now);
  param.setTargetAtTime(to, now, seconds / 3);
}

/** Bring what is heard in line with the place, the settings and the voice. */
function update() {
  const silent = !state.on || Object.keys(wanted).length === 0;
  if (!ctx) {
    if (silent) return;
    ctx = open();
  }
  if (ctx.state === "suspended" && !silent) {
    void ctx.resume().catch(() => {});
    set({ waiting: true });
  }
  glide(master!.gain, loudness(), narratorState().speakingId ? 0.8 : 2);

  const layers = silent ? {} : wanted;
  for (const [layer, loud] of Object.entries(layers) as [Layer, number][]) {
    let r = running.get(layer);
    if (!r) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(master!);
      r = { gain, playing: startLayer(layer, ctx, gain), planned: ctx.currentTime };
      running.set(layer, r);
    }
    const under = theme !== null && MUSICAL.includes(layer);
    glide(r.gain.gain, under ? loud * 0.12 : loud, under ? 1 : FADE);
  }
  for (const [layer, r] of running) {
    if (layer in layers) continue;
    running.delete(layer);
    glide(r.gain.gain, 0, FADE);
    setTimeout(() => {
      r.playing.stop();
      r.gain.disconnect();
    }, FADE * 1000 + 1500);
  }
  if (running.size > 0) timer ??= setInterval(plan, 1000);
  else {
    clearInterval(timer);
    timer = undefined;
  }
  plan();
}

function plan() {
  if (!ctx || ctx.state !== "running") return;
  const until = ctx.currentTime + AHEAD;
  for (const r of running.values()) {
    const from = Math.max(r.planned, ctx.currentTime);
    if (from < until) r.playing.plan(from, until);
    r.planned = until;
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    set({
      on: typeof saved.on === "boolean" ? saved.on : SERVER.on,
      volume: typeof saved.volume === "number" ? Math.min(1, Math.max(0, saved.volume)) : SERVER.volume,
      music: typeof saved.music === "boolean" ? saved.music : SERVER.music,
      musicVolume:
        typeof saved.musicVolume === "number"
          ? Math.min(1, Math.max(0, saved.musicVolume))
          : SERVER.musicVolume,
    });
  } catch {
    /* The usual settings apply. */
  }
  // Browsers allow sound only after the first click or key.
  const wake = () => {
    if (ctx?.state === "suspended" && (state.on || state.music)) void ctx.resume().then(plan, () => {});
  };
  window.addEventListener("pointerdown", wake);
  window.addEventListener("keydown", wake);
  let speaking = false;
  onNarrator(() => {
    const now = narratorState().speakingId !== null;
    if (now === speaking) return;
    speaking = now;
    if (!ctx) return;
    glide(master!.gain, loudness(), now ? 0.8 : 2);
    glide(stage!.gain, themeLoudness(), now ? 0.8 : 2);
  });
}

export const ambience = {
  /** Let the sound follow a place. An empty soundscape fades to silence. */
  follow(next: Soundscape) {
    start();
    wanted = next;
    update();
  },
  /**
   * Play someone's theme, over the sounds of the place. Resolves to false when it
   * can't be heard, because the browser still waits for a first click.
   */
  async theme(next: Theme): Promise<boolean> {
    start();
    const ctx = open();
    if (ctx.state === "suspended")
      await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
    if (ctx.state !== "running") return false;
    ambience.endTheme();
    stage!.gain.cancelScheduledValues(ctx.currentTime);
    stage!.gain.setValueAtTime(themeLoudness(), ctx.currentTime);
    theme = {
      end: playTheme(ctx, next, stage!, ctx.currentTime),
      done: setTimeout(() => {
        theme = null;
        update();
      }, next.seconds * 1000),
    };
    update();
    return true;
  },

  endTheme() {
    if (!theme) return;
    clearTimeout(theme.done);
    theme.end();
    theme = null;
    update();
  },

  configure(patch: Partial<Settings>) {
    set(patch);
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          on: state.on,
          volume: state.volume,
          music: state.music,
          musicVolume: state.musicVolume,
        }),
      );
    } catch {
      /* The choice still applies until the page is closed. */
    }
    if (patch.music === false) ambience.endTheme();
    if (ctx) glide(stage!.gain, themeLoudness(), 0.5);
    update();
  },
};

export function useAmbience(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      start();
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
    () => SERVER,
  );
}
