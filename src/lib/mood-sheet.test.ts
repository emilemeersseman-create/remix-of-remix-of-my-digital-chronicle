import { expect, test } from "bun:test";
import { cropLike, moodsPrompt, mouthInCrop, sheetParts } from "./mood-sheet";
import { moodFileName, moodOfFile } from "./narrator-file";
import type { Mouth } from "./talking-photo";

const face = (x: number, y: number, apart: number): Mouth => ({
  x,
  y: y + apart,
  width: apart * 0.8,
  eyes: [x - apart / 2, x + apart / 2].map((at) => ({
    upper: [
      [at - 0.03, y],
      [at + 0.03, y],
    ],
    lower: [
      [at - 0.03, y],
      [at + 0.03, y],
    ],
  })),
});

test("a sheet has six parts that stay inside their own place", () => {
  const parts = sheetParts(1536, 1024);
  expect(parts.map((p) => p.mood)).toEqual([null, "happy", "sad", "angry", "afraid", "flirty"]);
  for (const [i, p] of parts.entries()) {
    expect(p.x).toBeGreaterThan((i % 3) * 512);
    expect(p.x + p.width).toBeLessThan(((i % 3) + 1) * 512);
    expect(p.y + p.height).toBeLessThan((Math.floor(i / 3) + 1) * 512);
  }
});

test("a face lands where it is in the normal picture", () => {
  const normal = face(0.5, 0.4, 0.2);
  const mood = face(0.55, 0.45, 0.15);
  const crop = cropLike(normal, mood, 500, 500);
  const moved = mouthInCrop(mood, crop, 500, 500);
  const middle = (m: Mouth) => (m.eyes![0].upper[0][0] + m.eyes![1].upper[1][0]) / 2;
  expect(middle(moved)).toBeCloseTo(0.5, 3);
  expect(moved.eyes![0].upper[0][1]).toBeCloseTo(0.4, 3);
  expect(crop.x).toBeGreaterThanOrEqual(0);
  expect(crop.x + crop.side).toBeLessThanOrEqual(500.001);
});

test("a flirty face is only asked for when it may be", () => {
  expect(moodsPrompt(true)).toContain("Flirty");
  expect(moodsPrompt(false)).not.toMatch(/flirt/i);
});

test("a mood's file is found back with its narrator", () => {
  const name = moodFileName({ kind: "photo", image: "abc" }, "sad");
  expect(moodOfFile(name)?.mood).toBe("sad");
  expect(name.startsWith(moodOfFile(name)!.of.replace(/\.jpg$/, ""))).toBe(true);
  expect(moodOfFile(moodOfFile(name)!.of)).toBeNull();
});
