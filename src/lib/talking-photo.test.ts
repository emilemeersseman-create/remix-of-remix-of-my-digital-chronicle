import { expect, test } from "bun:test";
import { mouthOpening } from "./mouth";
import { findLips, movingArea, openMouth, readMouth, type Pixels } from "./talking-photo";

const mouth = { x: 0.5, y: 0.6, width: 0.2 };
const picture: Pixels = { width: 200, height: 200, data: new Uint8ClampedArray(200 * 200 * 4) };
for (let i = 0; i < picture.data.length; i++)
  picture.data[i] = i % 4 === 3 ? 255 : 120 + Math.floor(i / 800) / 4;
/** A smile: the dark line between the lips is higher at the corners. */
const smile = (x: number) => 122 - Math.round(((x - 100) / 20) ** 2 * 5);
for (let x = 78; x <= 122; x++)
  for (let k = 0; k < 3; k++) picture.data[(smile(x) * 200 + x) * 4 + k] = 60;

function drawn(amount: number) {
  const area = movingArea(mouth, 200, 200);
  const out = {
    width: area.width,
    height: area.height,
    data: new Uint8ClampedArray(area.width * area.height * 4),
  };
  openMouth(picture, out, area, findLips(picture, area, mouth), amount);
  const at = (x: number, y: number) => out.data[((y - area.y) * area.width + (x - area.x)) * 4];
  return { area, at };
}

test("the line between the lips is followed, also where it curves", () => {
  const area = movingArea(mouth, 200, 200);
  const { seam } = findLips(picture, area, mouth);
  for (let x = 84; x <= 116; x++)
    expect(Math.abs(seam[x - area.x] - 0.5 - smile(x))).toBeLessThan(1.6);
});

test("a closed mouth leaves the picture exactly as it is", () => {
  const { area, at } = drawn(0);
  for (let y = area.y; y < area.y + area.height; y++)
    for (let x = area.x; x < area.x + area.width; x++)
      expect(at(x, y)).toBe(picture.data[(y * 200 + x) * 4]);
});

test("an open mouth is dark between the lips and meets the picture at every edge", () => {
  const { area, at } = drawn(1);
  expect(at(100, 126)).toBeLessThan(80);
  // The corners stay closed.
  expect(at(80, 125)).toBeGreaterThan(100);
  const same = (x: number, y: number) => Math.abs(at(x, y) - picture.data[(y * 200 + x) * 4]) <= 2;
  for (let x = area.x; x < area.x + area.width; x++)
    expect(same(x, area.y) && same(x, area.y + area.height - 1)).toBe(true);
  for (let y = area.y; y < area.y + area.height; y++)
    expect(same(area.x, y) && same(area.x + area.width - 1, y)).toBe(true);
});

test("only a believable answer about the lips is used", () => {
  expect(readMouth("[560, 420, 620, 580]")).toEqual({
    x: 0.5,
    y: 0.5900000000000001,
    width: 0.15999999999999998,
  });
  expect(readMouth("I can't tell.")).toBeNull();
  expect(readMouth("[0, 0, 1000, 1000]")).toBeNull();
});

test("the mouth follows the words, and rests in silence", () => {
  expect(mouthOpening(1000, null, null)).toBe(0);
  expect(mouthOpening(5000, 0, { at: 0, letters: 5 })).toBe(0);
  const open = Array.from({ length: 30 }, (_, i) => mouthOpening(i * 10, 0, { at: 0, letters: 5 }));
  expect(Math.max(...open)).toBeGreaterThan(0.5);
  for (let t = 0; t < 4000; t += 7) {
    const o = mouthOpening(t, 0, null);
    expect(o >= 0 && o <= 1).toBe(true);
  }
});
