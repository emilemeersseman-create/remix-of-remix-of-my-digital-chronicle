import type { Layer } from "./soundscape";

/**
 * Soft sounds made by the browser itself, without recordings or downloads.
 * A layer has a steady part and, for some, small events such as single drops.
 */
export interface Playing {
  /** Plan the events between two moments of the sound clock. */
  plan(from: number, to: number): void;
  /** End the steady part. */
  stop(): void;
}

type Random = () => number;

interface Tools {
  ctx: BaseAudioContext;
  out: AudioNode;
  random: Random;
  /** Everything that sounds on until it is stopped. */
  steady: AudioScheduledSourceNode[];
}

const SECONDS = 9;
const noises = new WeakMap<BaseAudioContext, Record<"white" | "brown", AudioBuffer>>();

/** Long stretches of noise in stereo, joined without a click where they repeat. */
function noiseOf(ctx: BaseAudioContext) {
  const known = noises.get(ctx);
  if (known) return known;
  const length = SECONDS * ctx.sampleRate;
  const fade = Math.floor(ctx.sampleRate / 2);
  const make = (brown: boolean) => {
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const raw = new Float32Array(length + fade);
      let last = 0;
      for (let i = 0; i < raw.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        raw[i] = brown ? last * 3.5 : white * 0.5;
      }
      const data = buffer.getChannelData(c);
      data.set(raw.subarray(0, length));
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[i] = raw[i] * Math.sqrt(t) + raw[length + i] * Math.sqrt(1 - t);
      }
    }
    return buffer;
  };
  const made = { white: make(false), brown: make(true) };
  noises.set(ctx, made);
  return made;
}

function gain(ctx: BaseAudioContext, value: number, to: AudioNode): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q: number, to: AudioNode) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(to);
  return f;
}

function noise({ ctx, random, steady }: Tools, kind: "white" | "brown", to: AudioNode): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = noiseOf(ctx)[kind];
  source.loop = true;
  source.connect(to);
  source.start(0, random() * SECONDS);
  steady.push(source);
  return source;
}

/** Let a value go slowly up and down. */
function sway({ ctx, steady }: Tools, target: AudioParam, perSecond: number, depth: number) {
  const wave = ctx.createOscillator();
  wave.frequency.value = perSecond;
  wave.connect(gain(ctx, depth, target as unknown as AudioNode));
  wave.start();
  steady.push(wave);
}

/** A short sound at one moment: it swells in `attack` seconds and dies away. */
function envelope(t: Tools, at: number, attack: number, decay: number, loud: number, side: number): GainNode {
  const pan = t.ctx.createStereoPanner();
  pan.pan.value = side;
  pan.connect(t.out);
  const g = gain(t.ctx, 0, pan);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(loud, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function tone(t: Tools, at: number, from: number, to: number, attack: number, decay: number, loud: number, side: number) {
  const o = t.ctx.createOscillator();
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  o.connect(envelope(t, at, attack, decay, loud, side));
  o.start(at);
  o.stop(at + attack + decay + 0.05);
}

function puff(
  t: Tools,
  at: number,
  type: BiquadFilterType,
  frequency: number,
  q: number,
  attack: number,
  decay: number,
  loud: number,
  side: number,
) {
  const source = t.ctx.createBufferSource();
  source.buffer = noiseOf(t.ctx).white;
  source.connect(filter(t.ctx, type, frequency, q, envelope(t, at, attack, decay, loud, side)));
  source.start(at, t.random() * Math.max(0, SECONDS - attack - decay - 0.1), attack + decay + 0.05);
}

/** Events that come at random, on average so many per second. */
const nowAndThen = (random: Random, perSecond: number, event: (at: number) => void): Playing["plan"] => {
  return (from, to) => {
    for (let at = from; (at -= Math.log(1 - random()) / perSecond) < to; ) event(at);
  };
};

/** Events in a rhythm that goes on from one stretch of time to the next. */
const rhythm = (every: number, event: (at: number, n: number) => void): Playing["plan"] => {
  return (from, to) => {
    for (let n = Math.ceil(from / every); n * every < to; n++) event(n * every, n);
  };
};

const nothing: Playing["plan"] = () => {};

/** A drop: a tiny tone that slides up, as drops do when they close over a bubble of air. */
const drop = (t: Tools, low: number, high: number, loud: number) => (at: number) => {
  const pitch = low + (high - low) * t.random() ** 2;
  tone(t, at, pitch, pitch * 1.25, 0.002, 0.03 + t.random() * 0.05, loud * (0.3 + 0.7 * t.random()), t.random() * 1.8 - 0.9);
};

const LAYERS: Record<Layer, (t: Tools) => Playing["plan"]> = {
  rain(t) {
    const { ctx, out } = t;
    noise(t, "white", filter(ctx, "highpass", 900, 0.3, filter(ctx, "lowpass", 5200, 0.3, gain(ctx, 0.075, out))));
    noise(t, "brown", filter(ctx, "lowpass", 500, 0.3, gain(ctx, 0.12, out)));
    return nowAndThen(t.random, 14, drop(t, 700, 2600, 0.02));
  },
  rainOnWindow(t) {
    const { ctx, out } = t;
    noise(t, "white", filter(ctx, "lowpass", 900, 0.3, gain(ctx, 0.1, out)));
    const far = nowAndThen(t.random, 9, (at) =>
      puff(t, at, "bandpass", 1500 + t.random() * 2500, 5, 0.001, 0.018 + t.random() * 0.02, 0.09 * t.random(), t.random() * 1.6 - 0.8),
    );
    const near = nowAndThen(t.random, 1.6, drop(t, 500, 1400, 0.035));
    return (from, to) => {
      far(from, to);
      near(from, to);
    };
  },
  wind(t) {
    const { ctx, out } = t;
    for (const [frequency, speed, loud] of [
      [260, 0.07, 0.5],
      [520, 0.113, 0.22],
    ]) {
      const level = gain(ctx, loud * 0.6, out);
      sway(t, level.gain, speed, loud * 0.4);
      const f = filter(ctx, "bandpass", frequency, 1.1, level);
      sway(t, f.frequency, speed * 0.77, frequency * 0.35);
      noise(t, "brown", f);
    }
    return nothing;
  },
  thunder(t) {
    // Far away: a dull blow that rolls on and dies out.
    return nowAndThen(t.random, 0.045, (at) => {
      const side = t.random() * 1.2 - 0.6;
      const rolls = 3 + Math.floor(t.random() * 4);
      for (let i = 0, when = at; i < rolls; i++, when += 0.35 + t.random() * 0.8)
        rumble(t, when, 90 + t.random() * 110, 0.12 + t.random() * 0.4, 1.8 + t.random() * 1.8, 0.7 / (1 + i * 0.45), side + i * 0.08);
    });
  },
  waves(t) {
    const { ctx, out } = t;
    noise(t, "brown", filter(ctx, "lowpass", 320, 0.3, gain(ctx, 0.22, out)));
    // Each wave swells, breaks and draws back over the sand.
    return rhythm(8.7, (beat) => {
      const at = beat + t.random() * 1.6;
      const side = t.random() * 0.8 - 0.4;
      puffLong(t, at, 480, 2.6, 4.2, 0.24, side);
      puffLong(t, at + 1.9, 2300, 1.1, 4.4, 0.05, -side);
    });
  },
  lapping(t) {
    const { ctx, out } = t;
    noise(t, "brown", filter(ctx, "lowpass", 260, 0.3, gain(ctx, 0.14, out)));
    const slap = nowAndThen(t.random, 0.75, (at) =>
      puffLong(t, at, 380 + t.random() * 420, 0.12 + t.random() * 0.2, 0.5 + t.random() * 0.6, 0.11, t.random() * 1.4 - 0.7),
    );
    const drops = nowAndThen(t.random, 1.1, drop(t, 320, 900, 0.028));
    return (from, to) => {
      slap(from, to);
      drops(from, to);
    };
  },
  creaks(t) {
    // Wood that rubs: a quick row of small knocks.
    return nowAndThen(t.random, 0.11, (at) => {
      const side = t.random() * 1.2 - 0.6;
      const pitch = 210 + t.random() * 160;
      const count = 9 + Math.floor(t.random() * 9);
      for (let i = 0; i < count; i++)
        puff(t, at + i * (0.035 + 0.012 * Math.sin(i)), "bandpass", pitch * (1 + i * 0.012), 14, 0.003, 0.05, 0.22 * Math.sin((Math.PI * (i + 1)) / (count + 1)), side);
    });
  },
  foghorn(t) {
    return nowAndThen(t.random, 0.022, (at) => {
      for (const [pitch, loud] of [
        [98, 0.05],
        [147, 0.018],
      ])
        tone(t, at, pitch, pitch * 0.985, 0.8, 3.4, loud, 0.45);
    });
  },
  traffic(t) {
    const { ctx, out } = t;
    noise(t, "brown", filter(ctx, "lowpass", 190, 0.4, gain(ctx, 0.3, out)));
    return nowAndThen(t.random, 0.14, (at) =>
      puffLong(t, at, 420 + t.random() * 260, 2.2 + t.random() * 1.5, 3.4, 0.09, t.random() * 1.6 - 0.8),
    );
  },
  voices(t) {
    // A murmur without words: soft vowels from a few places in the room.
    const vowels = [
      [310, 870],
      [440, 1020],
      [530, 1840],
      [390, 1990],
      [640, 1190],
    ];
    const plans = Array.from({ length: 6 }, (_, i) => {
      const base = i % 2 ? 105 + t.random() * 25 : 175 + t.random() * 40;
      const side = (i / 5) * 1.6 - 0.8;
      let free = 0;
      return nowAndThen(t.random, 2.6, (at) => {
        if (at < free) return;
        const [f1, f2] = vowels[Math.floor(t.random() * vowels.length)];
        const length = 0.1 + t.random() * 0.16;
        free = at + length * 0.9;
        const o = t.ctx.createOscillator();
        o.type = "sawtooth";
        const pitch = base * (0.9 + t.random() * 0.25);
        o.frequency.setValueAtTime(pitch, at);
        o.frequency.linearRampToValueAtTime(pitch * (0.92 + t.random() * 0.12), at + length + 0.1);
        const e = envelope(t, at, length * 0.4, length, 0.05, side);
        const dull = filter(t.ctx, "lowpass", 1500, 0.3, e);
        o.connect(filter(t.ctx, "bandpass", f1, 5, dull));
        o.connect(filter(t.ctx, "bandpass", f2, 9, gain(t.ctx, 0.4, dull)));
        o.start(at);
        o.stop(at + length * 1.4 + 0.1);
      });
    });
    return (from, to) => plans.forEach((plan) => plan(from, to));
  },
  clinks(t) {
    return nowAndThen(t.random, 0.28, (at) => {
      const side = t.random() * 1.4 - 0.7;
      const pitch = 2100 + t.random() * 1500;
      for (const [ratio, loud] of [
        [1, 0.012],
        [1.51, 0.007],
        [2.27, 0.004],
      ])
        tone(t, at, pitch * ratio, pitch * ratio * 0.999, 0.001, 0.25 + t.random() * 0.25, loud, side);
    });
  },
  steps(t) {
    // Someone passes by on the stones.
    return nowAndThen(t.random, 0.05, (at) => {
      const right = t.random() < 0.5 ? 1 : -1;
      const pace = 0.52 + t.random() * 0.12;
      for (let i = 0; i < 12; i++) {
        const near = Math.sin((Math.PI * (i + 1)) / 13);
        const when = at + i * pace + t.random() * 0.02;
        puff(t, when, "lowpass", 420 + near * 500, 1, 0.002, 0.06, 0.13 * near, right * (i / 6 - 1) * 0.8);
        puff(t, when + 0.07, "bandpass", 1700, 2, 0.002, 0.03, 0.03 * near, right * (i / 6 - 1) * 0.8);
      }
    });
  },
  bell(t) {
    return nowAndThen(t.random, 0.011, (at) => {
      for (let n = 0; n < 3; n++)
        for (const [ratio, loud, decay] of [
          [0.5, 0.012, 5],
          [1, 0.018, 4],
          [1.19, 0.01, 3],
          [1.5, 0.006, 2.2],
          [2, 0.007, 1.8],
        ])
          tone(t, at + n * 2.6, 392 * ratio, 392 * ratio * 0.999, 0.02, decay, loud, 0.5);
    });
  },
  leaves(t) {
    const { ctx, out } = t;
    const level = gain(ctx, 0.028, out);
    sway(t, level.gain, 0.09, 0.014);
    sway(t, level.gain, 0.23, 0.007);
    noise(t, "white", filter(ctx, "bandpass", 3100, 0.5, level));
    return nothing;
  },
  birds(t) {
    return nowAndThen(t.random, 0.2, (at) => {
      const side = t.random() * 1.6 - 0.8;
      const pitch = 2300 + t.random() * 1700;
      const count = 2 + Math.floor(t.random() * 4);
      const loud = 0.006 + t.random() * 0.008;
      const up = t.random() < 0.5 ? 1.22 : 0.84;
      for (let i = 0; i < count; i++)
        tone(t, at + i * 0.17, pitch, pitch * up, 0.025, 0.08, loud, side);
    });
  },
  gulls(t) {
    return nowAndThen(t.random, 0.06, (at) => {
      const side = t.random() * 1.6 - 0.8;
      const pitch = 980 + t.random() * 320;
      const count = 2 + Math.floor(t.random() * 4);
      for (let i = 0; i < count; i++) {
        const when = at + i * 0.42;
        const loud = 0.01 * (1 - i / (count + 2));
        tone(t, when, pitch * 1.12, pitch * 0.82, 0.05, 0.26, loud, side);
        tone(t, when, pitch * 2.24, pitch * 1.64, 0.05, 0.2, loud * 0.35, side);
      }
    });
  },
  owl(t) {
    return nowAndThen(t.random, 0.035, (at) => {
      const side = t.random() * 1.4 - 0.7;
      const pitch = 350 + t.random() * 60;
      // Hoo … hu-hu-hooo.
      for (const [when, long] of [
        [0, 0.5],
        [1.5, 0.12],
        [1.75, 0.12],
        [2.05, 0.75],
      ])
        tone(t, at + when, pitch, pitch * 0.94, 0.07, long, 0.02, side);
    });
  },
  crickets(t) {
    const pairs = [
      { every: 0.92, pitch: 4150, side: -0.6 },
      { every: 1.13, pitch: 4520, side: 0.55 },
    ].map(({ every, pitch, side }) =>
      rhythm(every, (at) => {
        for (let i = 0; i < 3; i++) tone(t, at + i * 0.045, pitch, pitch, 0.012, 0.022, 0.008, side);
      }),
    );
    return (from, to) => pairs.forEach((plan) => plan(from, to));
  },
  fire(t) {
    const { ctx, out } = t;
    const level = gain(ctx, 0.2, out);
    sway(t, level.gain, 0.31, 0.06);
    noise(t, "brown", filter(ctx, "lowpass", 300, 0.4, level));
    const small = nowAndThen(t.random, 7, (at) =>
      puff(t, at, "bandpass", 1200 + t.random() * 3800, 2.5, 0.0008, 0.006 + t.random() * 0.018, 0.16 * t.random() ** 2, t.random() - 0.5),
    );
    const big = nowAndThen(t.random, 0.35, (at) =>
      puff(t, at, "bandpass", 700 + t.random() * 700, 1.5, 0.001, 0.05, 0.16, t.random() * 0.8 - 0.4),
    );
    return (from, to) => {
      small(from, to);
      big(from, to);
    };
  },
  clock(t) {
    return rhythm(1, (at, n) => {
      puff(t, at, "bandpass", n % 2 ? 1650 : 2050, 7, 0.001, 0.022, 0.09, 0.35);
      puff(t, at, "lowpass", 380, 1, 0.001, 0.03, 0.05, 0.35);
    });
  },
  pages(t) {
    return nowAndThen(t.random, 0.055, (at) => {
      const side = t.random() * 0.8 - 0.4;
      puff(t, at, "bandpass", 2600, 0.7, 0.16, 0.2, 0.045, side);
      puff(t, at + 0.3, "bandpass", 1500, 0.8, 0.03, 0.16, 0.06, side + 0.2);
    });
  },
  room(t) {
    noise(t, "brown", filter(t.ctx, "lowpass", 170, 0.3, gain(t.ctx, 0.12, t.out)));
    return nothing;
  },
  train(t) {
    const { ctx, out } = t;
    noise(t, "brown", filter(ctx, "lowpass", 230, 0.4, gain(ctx, 0.34, out)));
    return rhythm(1.45, (at) => {
      for (const [later, loud] of [
        [0, 0.2],
        [0.15, 0.16],
        [0.62, 0.11],
        [0.77, 0.09],
      ])
        puff(t, at + later, "lowpass", 260, 2, 0.006, 0.11, loud, later < 0.5 ? -0.2 : 0.2);
    });
  },
  clubBeat(t) {
    // Slow and heavy, as if through a wall: a deep drum, a bass line and a little of the cymbals.
    const beat = 60 / 98;
    const wall = { ...t, out: filter(t.ctx, "lowpass", 650, 0.5, t.out) };
    const line = [55, 55, 65.4, 55, 49, 49, 58.3, 49];
    return rhythm(beat / 2, (at, n) => {
      const step = n % 32;
      if (n % 2 === 0) tone(wall, at, 120, 44, 0.004, 0.26, 0.55, 0);
      else puff(t, at, "highpass", 6000, 0.5, 0.002, 0.05, 0.008, 0.2);
      if (n % 8 === 4) puff(wall, at, "bandpass", 380, 0.8, 0.003, 0.16, 0.35, 0);
      if (step % 4 !== 0) note(wall, at, line[Math.floor(step / 4)], "sawtooth", 0.02, beat * 0.55, 0.2, 0);
      if (step % 16 === 0)
        for (const [i, ratio] of [4, 4.76, 6].entries())
          note(wall, at, line[Math.floor(step / 4)] * ratio, "sawtooth", 0.5, beat * 7, 0.035, i * 0.5 - 0.5);
    });
  },
  slowMusic(t) {
    // Late-night music: soft electric piano, a deep bass, brushes, and now and then a few low notes on top.
    const beat = 60 / 58;
    const chords = [
      { bass: 55, notes: [220, 261.6, 329.6, 392, 493.9] },
      { bass: 73.4, notes: [220, 261.6, 349.2, 329.6 * 2] },
      { bass: 43.65, notes: [207.7, 261.6, 311.1, 392] },
      { bass: 41.2, notes: [207.7, 293.7, 349.2, 493.9] },
    ];
    const lead = [440, 392, 329.6, 293.7, 261.6, 329.6];
    const warm = { ...t, out: filter(t.ctx, "lowpass", 1500, 0.4, t.out) };
    return rhythm(beat / 2, (at, n) => {
      const step = n % 8;
      const { bass, notes } = chords[Math.floor(n / 8) % chords.length];
      if (step === 0 || step === 5)
        for (const [i, pitch] of notes.entries()) {
          const when = at + i * 0.035;
          const loud = (step === 0 ? 0.085 : 0.045) * (0.85 + 0.3 * t.random());
          note(warm, when, pitch, "sine", 0.02, beat * (step === 0 ? 3.4 : 1.8), loud, i * 0.3 - 0.6);
          note(warm, when, pitch * 2, "sine", 0.01, beat, loud * 0.2, 0.6 - i * 0.3);
        }
      if (step === 0 || step === 3 || step === 4)
        note(warm, at, step === 3 ? bass * 1.5 : bass, "triangle", 0.03, beat * 1.5, step === 3 ? 0.07 : 0.13, 0);
      if (step % 2 === 0) puff(t, at, "bandpass", 3200, 0.6, 0.12, 0.3, step % 4 === 2 ? 0.022 : 0.01, 0.3);
      if (n % 32 >= 18 && n % 32 < 30 && step % 2 === 0)
        note(warm, at + 0.05 * t.random(), lead[((n % 32) - 18) >> 1], "triangle", 0.18, beat * 1.4, 0.09, -0.15);
    });
  },
  heartbeat(t) {
    return rhythm(60 / 58, (at) => {
      tone(t, at, 68, 42, 0.012, 0.16, 0.3, 0);
      tone(t, at + 0.3, 58, 38, 0.012, 0.13, 0.2, 0);
    });
  },
  sheets(t) {
    // Fabric that slides: two or three soft strokes.
    return nowAndThen(t.random, 0.16, (at) => {
      const side = t.random() * 0.8 - 0.4;
      const count = 2 + Math.floor(t.random() * 2);
      for (let i = 0; i < count; i++)
        puffLong(t, at + i * (0.4 + t.random() * 0.3), 1500 + t.random() * 1500, 0.2, 0.45, 0.035 + t.random() * 0.025, side + i * 0.1);
    });
  },
};

/** A held note of an instrument. */
function note(t: Tools, at: number, pitch: number, type: OscillatorType, attack: number, decay: number, loud: number, side: number) {
  const o = t.ctx.createOscillator();
  o.type = type;
  o.frequency.value = pitch;
  o.connect(envelope(t, at, attack, decay, loud, side));
  o.start(at);
  o.stop(at + attack + decay + 0.05);
}

/** A low roll of noise, as of thunder. */
function rumble(t: Tools, at: number, frequency: number, attack: number, decay: number, loud: number, side: number) {
  const source = t.ctx.createBufferSource();
  source.buffer = noiseOf(t.ctx).brown;
  source.connect(filter(t.ctx, "lowpass", frequency, 0.4, envelope(t, at, attack, decay, loud, side)));
  source.start(at, t.random() * (SECONDS - attack - decay - 0.1), attack + decay + 0.05);
}

/** A longer, softer rush of noise. */
function puffLong(t: Tools, at: number, frequency: number, attack: number, decay: number, loud: number, side: number) {
  puff(t, at, "bandpass", frequency, 0.6, attack, decay, loud, side);
}

/** Brings the layers to a similar loudness, measured from half a minute of each. */
const LEVELS: Partial<Record<Layer, number>> = {
  rainOnWindow: 2.4,
  creaks: 7,
  foghorn: 1.6,
  traffic: 0.55,
  voices: 3.2,
  clinks: 2,
  steps: 2,
  bell: 1.6,
  leaves: 2.8,
  birds: 2.6,
  thunder: 0.5,
  gulls: 2.4,
  owl: 1.8,
  crickets: 1.8,
  clock: 3,
  pages: 3,
  train: 0.7,
  waves: 0.75,
  fire: 0.8,
  clubBeat: 0.8,
  sheets: 4,
};

export function startLayer(
  layer: Layer,
  ctx: BaseAudioContext,
  out: AudioNode,
  random: Random = Math.random,
): Playing {
  const steady: AudioScheduledSourceNode[] = [];
  const level = gain(ctx, LEVELS[layer] ?? 1, out);
  const plan = LAYERS[layer]({ ctx, out: level, random, steady });
  return { plan, stop: () => steady.forEach((s) => s.stop()) };
}
