import type { Mood } from "./mood";
import type { Gender } from "./speech";

// A short melody of their own for everyone who matters. Composed from their name by
// the app itself, so it is always the same one, and it costs no AI call.

export type Instrument = "piano" | "harp" | "music box" | "strings" | "flute";

export interface ThemeNote {
  /** Seconds from the start. */
  at: number;
  /** In hertz. */
  pitch: number;
  /** How long it sounds, in seconds. */
  long: number;
  /** From 0 to 1. */
  loud: number;
  part: "melody" | "chord" | "bass";
}

export interface Theme {
  instrument: Instrument;
  notes: ThemeNote[];
  seconds: number;
}

/** The seven notes of a scale, in half tones. The feeling for the player decides which one, and how fast it goes. */
const FEEL: Record<Mood, { scale: number[]; beat: number }> = {
  love: { scale: [0, 2, 4, 5, 7, 9, 11], beat: 0.68 },
  warm: { scale: [0, 2, 4, 5, 7, 9, 11], beat: 0.54 },
  neutral: { scale: [0, 2, 3, 5, 7, 9, 10], beat: 0.58 },
  wary: { scale: [0, 2, 3, 5, 7, 8, 10], beat: 0.62 },
  afraid: { scale: [0, 2, 3, 5, 7, 8, 11], beat: 0.5 },
  hostile: { scale: [0, 1, 3, 5, 7, 8, 10], beat: 0.7 },
};

const INSTRUMENTS: Instrument[] = ["piano", "harp", "music box", "strings", "flute"];

/** Chords by the step of the scale they stand on. The last bar always comes home. */
const CHORDS = [
  [0, 5, 3, 0],
  [0, 3, 4, 0],
  [0, 5, 4, 0],
  [0, 2, 3, 0],
  [0, 3, 5, 0],
];

/** Rhythms of one bar, in beats. */
const THREE = [[1, 1, 1], [2, 1], [1.5, 0.5, 1], [1, 0.5, 0.5, 1], [0.5, 0.5, 2]];
const FOUR = [[1, 1, 2], [2, 1, 1], [1.5, 0.5, 2], [1, 0.5, 0.5, 2], [3, 1]];

function dice(seed: string) {
  let n = 2166136261;
  for (const letter of seed) n = Math.imul(n ^ letter.codePointAt(0)!, 16777619);
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Four bars for someone. `turn` gives another melody for the same name. The mood
 * changes only the scale and the speed, so the melody stays recognisable.
 */
export function themeOf(
  name: string,
  { voice = "woman", mood = "neutral", turn = 0 }: { voice?: Gender; mood?: Mood; turn?: number } = {},
): Theme {
  const roll = dice(`${name.trim().toLowerCase()}#${turn}`);
  const pick = <T>(from: T[]): T => from[Math.floor(roll() * from.length)];
  const instrument = pick(INSTRUMENTS);
  const beats = roll() < 0.5 ? 3 : 4;
  const rhythms = beats === 3 ? THREE : FOUR;
  const chords = pick(CHORDS);
  const first = pick(rhythms);
  const third = pick(rhythms);
  const rolled = roll() < 0.6;
  // From A to E, and an octave lower for a man. A music box is always high.
  const home = 57 + Math.floor(roll() * 8) - (voice === "man" && instrument !== "music box" ? 12 : 0);
  const { scale, beat } = FEEL[mood];

  const hertz = (step: number, octave = 0) => {
    const oct = Math.floor(step / 7);
    return 440 * 2 ** ((home + scale[step - oct * 7] + 12 * (oct + octave) - 69) / 12);
  };
  const lift = instrument === "music box" ? 2 : 1;
  const notes: ThemeNote[] = [];
  const add = (note: ThemeNote) => notes.push(note);

  // Steps of the scale, where 0 is home and 7 is home an octave higher.
  let step = pick([0, 2, 4]);
  let way = roll() < 0.6 ? 1 : -1;
  for (const [bar, root] of chords.entries()) {
    const start = bar * beats * beat;
    const last = bar === chords.length - 1;
    const chord = [root, root + 2, root + 4];
    let at = 0;
    const rhythm = last ? [beats] : bar === 2 ? third : first;
    for (const [i, length] of rhythm.entries()) {
      const strong = Number.isInteger(at) && (at === 0 || at === 2);
      if (last) step = step > 3 ? 7 : 0;
      else if (strong && !(bar === 0 && i === 0)) {
        // The nearest note of the chord in the direction the melody goes.
        const near = [-7, 0, 7]
          .flatMap((o) => chord.map((c) => c + o))
          .filter((c) => c >= -1 && c <= 9 && c !== step)
          .sort((a, b) => Math.abs(a - step - way) - Math.abs(b - step - way));
        step = near[0];
      } else if (i > 0) step += way * (roll() < 0.75 ? 1 : 2);
      if (step >= 8) way = -1;
      else if (step <= 0) way = 1;
      else if (roll() < 0.3) way = -way;
      step = Math.max(-1, Math.min(9, step));
      add({
        at: start + at * beat,
        pitch: hertz(step, lift),
        long: length * beat * (last ? 1.6 : 1.05),
        loud: strong ? 1 : 0.8,
        part: "melody",
      });
      at += length;
    }
    // Lower than this, most speakers give nothing.
    const bass = hertz(root > 3 ? root - 7 : root, -1);
    add({ at: start, pitch: bass < 65 ? bass * 2 : bass, long: beats * beat * 1.1, loud: 0.7, part: "bass" });
    chord.forEach((c, i) =>
      add({
        at: start + (rolled ? (last ? i * 0.09 : i * beat) : i * 0.03),
        pitch: hertz(c > 5 ? c - 7 : c),
        long: (rolled && !last ? beats - i : beats) * beat,
        loud: 0.45,
        part: "chord",
      }),
    );
  }
  notes.sort((a, b) => a.at - b.at);
  return { instrument, notes, seconds: chords.length * beats * beat + 1.6 };
}

interface Sound {
  /** Overtones: how many times the pitch, and how loud. */
  tones: [number, number][];
  type: OscillatorType;
  attack: number;
  /** A plucked note dies away by itself; a held one goes on until its end. */
  held: boolean;
  /** How long a plucked note rings, in seconds. */
  ring: number;
  bright: number;
  loud: number;
}
const SOUNDS: Record<Instrument, Sound> = {
  piano: { tones: [[1, 1], [2, 0.35], [3, 0.12], [4.01, 0.05]], type: "sine", attack: 0.008, held: false, ring: 2.2, bright: 2600, loud: 0.13 },
  harp: { tones: [[1, 1], [2, 0.5], [3, 0.2], [5, 0.05]], type: "sine", attack: 0.004, held: false, ring: 1.6, bright: 3200, loud: 0.13 },
  "music box": { tones: [[1, 1], [3.01, 0.22], [5.4, 0.07]], type: "sine", attack: 0.002, held: false, ring: 1.5, bright: 6000, loud: 0.12 },
  strings: { tones: [[1, 0.5], [1.004, 0.5], [0.997, 0.4]], type: "sawtooth", attack: 0.22, held: true, ring: 0.5, bright: 1300, loud: 0.085 },
  flute: { tones: [[1, 1], [2, 0.16], [3, 0.05]], type: "sine", attack: 0.09, held: true, ring: 0.25, bright: 2400, loud: 0.07 },
};

const rooms = new WeakMap<BaseAudioContext, AudioBuffer>();
/** The echo of a quiet hall. */
function roomOf(ctx: BaseAudioContext): AudioBuffer {
  const known = rooms.get(ctx);
  if (known) return known;
  const length = Math.floor(ctx.sampleRate * 2.4);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let dull = 0;
    for (let i = 0; i < length; i++) {
      dull += 0.35 * (Math.random() * 2 - 1 - dull);
      data[i] = dull * (1 - i / length) ** 3.2;
    }
  }
  rooms.set(ctx, buffer);
  return buffer;
}

/** Play a theme from this moment of the sound clock. Returns how to end it early. */
export function playTheme(ctx: BaseAudioContext, theme: Theme, out: AudioNode, from: number): () => void {
  const all = ctx.createGain();
  all.connect(out);
  const hall = ctx.createConvolver();
  hall.buffer = roomOf(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  all.connect(hall).connect(wet).connect(out);

  const sources: OscillatorNode[] = [];
  for (const { at, pitch, long, loud, part } of theme.notes) {
    // A soft piano goes along with the instruments that hold their notes.
    const sound = SOUNDS[part !== "melody" && SOUNDS[theme.instrument].held ? "piano" : theme.instrument];
    const start = from + at + 0.05;
    const end = sound.held ? start + long + sound.ring : start + Math.max(long, sound.ring);
    const volume = ctx.createGain();
    const peak = sound.loud * loud;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(peak, start + sound.attack);
    if (sound.held) {
      const off = start + Math.max(long - 0.05, sound.attack + 0.02);
      volume.gain.setValueAtTime(peak, off);
      volume.gain.exponentialRampToValueAtTime(0.0001, end);
    } else volume.gain.exponentialRampToValueAtTime(0.0001, end);
    const dull = ctx.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = Math.max(sound.bright, pitch * 1.5);
    dull.connect(volume).connect(all);
    for (const [times, level] of sound.tones) {
      const tone = ctx.createOscillator();
      tone.type = sound.type;
      tone.frequency.value = pitch * times;
      const amount = ctx.createGain();
      amount.gain.value = level;
      tone.connect(amount).connect(dull);
      tone.start(start);
      tone.stop(end + 0.05);
      sources.push(tone);
    }
  }
  return () => {
    const now = ctx.currentTime;
    all.gain.setTargetAtTime(0, now, 0.25);
    for (const s of sources) s.stop(now + 1.2);
  };
}
