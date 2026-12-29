import type { Language, VoiceLike } from "./speech";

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

export interface Spoken {
  /** Resolves when the last sound was heard. Rejects with an Error whose message is a short code. */
  play(onStart: () => void): Promise<void>;
  stop(): void;
}

/** Ask for a text right away. It is only heard once `play` is called, so the next one can be ready in time. */
export function speakOwn(text: string, voice: OwnVoice, speed: number): Spoken {
  const rate = speed / NORMAL_RATE;
  const abort = new AbortController();
  const sources = new Set<AudioBufferSourceNode>();
  const pieces: Float32Array<ArrayBuffer>[] = [];
  let finished = false;
  let failure: Error | null = null;
  let wake = () => {};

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
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const samples = read(value);
      if (samples.length) pieces.push(samples);
      wake();
    }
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
      let next = 0;
      let last: AudioBufferSourceNode | null = null;
      for (let i = 0; !abort.signal.aborted; ) {
        const waiting = pieces.length - i;
        const seconds = pieces.slice(i).reduce((sum, p) => sum + p.length, 0) / RATE;
        if (waiting === 0 || (!last && !finished && seconds < AHEAD)) {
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
        source.connect(meter);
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
      if (failure || !last) throw failure ?? new Error("own-voice-silent");
    },
    stop() {
      abort.abort();
      for (const source of sources) source.stop();
      wake();
    },
  };
}
