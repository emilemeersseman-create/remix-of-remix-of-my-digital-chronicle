import type { Language, VoiceLike } from "./speech";
import type { Delivery } from "./types";
import { whisperer } from "./whisper";

// The player's own voices, made and spoken by a small program on their own
// computer. Nothing leaves that computer and it costs no credits. The names
// come from that program: never write them in this (public) code.

const SERVER = "http://localhost:8123";
const RATE = 24_000;
/** A WAV file starts with this many bytes before the sound. */
const HEADER = 44;
/** The "Relaxed" reading speed plays these voices exactly as they were made. */
const NORMAL_RATE = 0.95;
/** Sound to have ready before playing, so that it doesn't stutter. */
const AHEAD = 0.25;
/** Seconds to wait for more sound on a busy computer, at most. Silence is worse than a gap now and then. */
const LONGEST_WAIT = 5;
/** Letters a slow voice reads in a second. */
const LETTERS = 11;

/**
 * Seconds of sound to have ready before playing. `pace` is how many seconds of
 * sound the computer makes in one second, and `rate` how many are played.
 */
export function soundAhead(toCome: number, pace: number, rate: number): number {
  const keepsUp = (pace * 0.85) / rate;
  if (keepsUp >= 1) return AHEAD;
  return Math.max(AHEAD, Math.min(LONGEST_WAIT * pace, (toCome * (1 - keepsUp)) / keepsUp));
}

/** Measured while the last text was made. */
let pace = 2;

/** Looks like a voice of the browser, so that menus and casting treat both alike. */
export interface OwnVoice extends VoiceLike {
  own: true;
  id: string;
  localService: true;
  default: false;
  voiceURI: string;
}

export const isOwn = (voice: VoiceLike): voice is OwnVoice => voice.own === true;

const LANGS: Record<Language, string> = { en: "en-US", nl: "nl-NL" };

/**
 * The voices on this computer. The browser asks the player's permission the first time.
 * Throws when the program isn't running or the browser refuses.
 */
export async function loadOwnVoices(signal?: AbortSignal): Promise<OwnVoice[]> {
  const response = await fetch(`${SERVER}/voices`, { signal });
  if (!response.ok) throw new Error(`voices: ${response.status}`);
  const { voices } = (await response.json()) as {
    voices: { id: string; name: string; languages: Language[] }[];
  };
  return voices.flatMap(({ id, name, languages }) =>
    languages.map((language): OwnVoice => ({
      own: true,
      id,
      name,
      lang: LANGS[language],
      localService: true,
      default: false,
      voiceURI: `own:${id}:${language}`,
    })),
  );
}

/** Whole samples out of loose bytes: a sample may be cut in two between pieces. */
export function sampleReader() {
  let skip = HEADER;
  let rest = new Uint8Array(0);
  return (bytes: Uint8Array): Float32Array<ArrayBuffer> => {
    const all = new Uint8Array(rest.length + bytes.length);
    all.set(rest);
    all.set(bytes, rest.length);
    const from = Math.min(skip, all.length);
    skip -= from;
    const count = (all.length - from) >> 1;
    rest = all.slice(from + count * 2);
    const view = new DataView(all.buffer, from);
    const samples = new Float32Array(count);
    for (let i = 0; i < count; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
    return samples;
  };
}

let context: AudioContext | null = null;
let meter: AnalyserNode | null = null;

function output() {
  if (!context || !meter) {
    context = new AudioContext();
    meter = context.createAnalyser();
    meter.fftSize = 512;
    meter.connect(context.destination);
  }
  return { context, meter };
}

/** How loud the voice is right now, from 0 to 1, for the moving mouth. */
export function ownLoudness(): number {
  if (!meter) return 0;
  const wave = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(wave);
  const power = wave.reduce((sum, x) => sum + x * x, 0) / wave.length;
  return Math.min(1, Math.sqrt(power) * 9);
}

/** Playing faster also makes a voice higher, as when someone raises it. */
const SPEED: Record<Delivery, number> = {
  whisper: 0.96,
  soft: 0.97,
  shout: 1.07,
  scream: 1.16,
  happy: 1.06,
  sad: 0.92,
  angry: 0.97,
  afraid: 1.08,
  // These are the voices of real people, so this stays a soft voice and nothing more.
  seductive: 0.97,
};
const QUIET: Partial<Record<Delivery, number>> = {
  soft: 0.55,
  seductive: 0.55,
  sad: 0.65,
  afraid: 0.7,
};

/** What the sound passes through on its way out. Shouting is pressed and sharp, not only louder. */
function throughVoice(
  context: BaseAudioContext,
  end: AudioNode,
  tremblers: Set<AudioScheduledSourceNode>,
  say?: Delivery,
): AudioNode {
  if (!say || say === "whisper" || say === "happy") return end;
  const volume = context.createGain();
  volume.connect(end);
  const quiet = QUIET[say];
  if (quiet) {
    volume.gain.value = quiet;
    if (say === "afraid") {
      // A trembling voice.
      const tremble = context.createOscillator();
      const depth = context.createGain();
      tremble.frequency.value = 7;
      depth.gain.value = 0.22;
      tremble.connect(depth).connect(volume.gain);
      tremble.start();
      tremblers.add(tremble);
    }
    return volume;
  }
  const scream = say === "scream";
  volume.gain.value = scream ? 1.25 : say === "angry" ? 0.9 : 1.15;
  const press = context.createDynamicsCompressor();
  press.threshold.value = scream ? -34 : -28;
  press.ratio.value = scream ? 10 : 6;
  press.attack.value = 0.002;
  press.release.value = 0.08;
  press.connect(volume);
  const sharp = context.createBiquadFilter();
  sharp.type = "peaking";
  sharp.frequency.value = scream ? 3200 : 2600;
  sharp.Q.value = 0.7;
  sharp.gain.value = scream ? 10 : 7;
  sharp.connect(press);
  return sharp;
}

export interface Spoken {
  /** Resolves when the last sound was heard. Rejects with an Error whose message is a short code. */
  play(onStart: () => void): Promise<void>;
  stop(): void;
}

/** Ask for a text right away. It is only heard once `play` is called, so the next one can be ready in time. */
export function speakOwn(text: string, voice: OwnVoice, speed: number, say?: Delivery): Spoken {
  const rate = (speed / NORMAL_RATE) * (say ? SPEED[say] : 1);
  const whisper = say === "whisper" ? whisperer() : null;
  const abort = new AbortController();
  const sources = new Set<AudioScheduledSourceNode>();
  const pieces: Float32Array<ArrayBuffer>[] = [];
  let finished = false;
  let failure: Error | null = null;
  let wake = () => {};
  let made = 0;

  const fetching = (async () => {
    const response = await fetch(`${SERVER}/say`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: voice.id, language: voice.lang.slice(0, 2) }),
      signal: abort.signal,
    });
    if (!response.ok || !response.body) throw new Error("own-voice-failed");
    const read = sampleReader();
    const reader = response.body.getReader();
    let since = 0;
    let first = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const samples = whisper ? whisper.push(read(value)) : read(value);
      if (samples.length) {
        pieces.push(samples);
        made += samples.length / RATE;
        const now = performance.now() / 1000;
        if (!since) [since, first] = [now, made];
        else if (now - since > 0.5) pace = Math.max(0.05, (made - first) / (now - since));
      }
      wake();
    }
    if (whisper) pieces.push(whisper.end());
  })()
    .catch((error: unknown) => {
      failure = error instanceof Error ? error : new Error("own-voice-failed");
    })
    .finally(() => {
      finished = true;
      wake();
    });

  return {
    async play(onStart) {
      const { context, meter } = output();
      if (context.state === "suspended") {
        // Stays waiting forever when the browser wants a press first.
        await Promise.race([context.resume(), new Promise((r) => setTimeout(r, 500))]);
        if (context.state === "suspended") throw new Error("not-allowed");
      }
      const way = throughVoice(context, meter, sources, say);
      let next = 0;
      let last: AudioBufferSourceNode | null = null;
      for (let i = 0; !abort.signal.aborted;) {
        const waiting = pieces.length - i;
        const seconds = pieces.slice(i).reduce((sum, p) => sum + p.length, 0) / RATE;
        // At the start, and after the sound ran out: one pause is better than a stutter.
        const silent = !last || next <= context.currentTime;
        const ahead = () => soundAhead(Math.max(0, text.length / LETTERS - made), pace, rate);
        if (waiting === 0 || (silent && !finished && seconds < ahead())) {
          if (finished) break;
          await new Promise<void>((resolve) => (wake = resolve));
          continue;
        }
        const piece = pieces[i++];
        const buffer = context.createBuffer(1, piece.length, RATE);
        buffer.copyToChannel(piece, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(way);
        if (!last) onStart();
        next = Math.max(next, context.currentTime + 0.02);
        source.start(next);
        next += buffer.duration / rate;
        sources.add(source);
        last = source;
      }
      await fetching;
      if (abort.signal.aborted) return;
      const left = next - context.currentTime;
      if (left > 0) await new Promise((resolve) => setTimeout(resolve, left * 1000));
      for (const source of sources) source.stop();
      if (failure || !last) throw failure ?? new Error("own-voice-silent");
    },
    stop() {
      abort.abort();
      for (const source of sources) source.stop();
      wake();
    },
  };
}
