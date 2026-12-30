import { expect, test } from "bun:test";
import { whisperer } from "./whisper";

const RATE = 24_000;
/** A buzzing vowel-like tone of 120 Hz, then silence. */
const voice = Float32Array.from({ length: RATE }, (_, i) =>
  i < RATE / 2
    ? 0.1 * [1, 2, 3, 4, 5, 6].reduce((s, h) => s + Math.sin((2 * Math.PI * 120 * h * i) / RATE), 0)
    : 0,
);
const join = (parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));
/** How much a sound repeats itself every `lag` samples, from 0 to 1. */
const tone = (x: Float32Array, lag = RATE / 120) => {
  let same = 0;
  let all = 0;
  for (let i = lag; i < x.length; i++) {
    same += x[i] * x[i - lag];
    all += x[i] * x[i];
  }
  return same / all;
};
const strength = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test("a whisper has no tone, stops where the voice stops, and is not longer", () => {
  const w = whisperer();
  const pieces: Float32Array[] = [];
  for (let i = 0; i < voice.length; i += 777) pieces.push(w.push(voice.slice(i, i + 777)));
  pieces.push(w.end());
  const out = join(pieces);
  expect(Math.abs(out.length - voice.length)).toBeLessThan(600);
  const spoken = out.slice(2400, 9600);
  expect(tone(voice.slice(2400, 9600))).toBeGreaterThan(0.95);
  expect(Math.abs(tone(spoken))).toBeLessThan(0.4);
  expect(strength(spoken)).toBeGreaterThan(0.01);
  expect(strength(out.slice(14_000, 23_000))).toBeLessThan(0.0005);
  expect(out.every(Number.isFinite)).toBe(true);
});
