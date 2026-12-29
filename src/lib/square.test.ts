import { expect, test } from "bun:test";
import { cropAround, fitCrop, startCrop } from "./square";

test("the first choice is the biggest square, a little above the middle", () => {
  expect(startCrop(600, 1000)).toEqual({ x: 0, y: 100, side: 600 });
  expect(startCrop(1000, 600)).toEqual({ x: 200, y: 0, side: 600 });
});

test("the square never leaves the picture", () => {
  const start = { x: 200, y: 100, side: 400 };
  expect(fitCrop(start, 1000, 600)).toEqual(start);
  expect(fitCrop({ x: -50, y: 900, side: 400 }, 1000, 600)).toEqual({ x: 0, y: 200, side: 400 });
  expect(fitCrop({ x: 10, y: 10, side: 9000 }, 1000, 600)).toEqual({ x: 10, y: 0, side: 600 });
});

test("an uploaded picture starts with the head in the window, also in a wide picture", () => {
  const level = (x: number): [number, number][] => [[x - 0.01, 0.3], [x + 0.01, 0.3]];
  const eyes = [0.79, 0.85].map((x) => ({ upper: level(x), lower: level(x) }));
  const c = cropAround({ x: 0.82, y: 0.42, width: 0.044, eyes }, 1400, 700);
  expect(c.side).toBeLessThan(600);
  expect(Math.abs(c.x + c.side / 2 - 0.82 * 1400)).toBeLessThan(90);
  expect(c.y).toBeLessThan(0.15 * 700);
  expect(c.y + c.side).toBeGreaterThan(0.5 * 700);
});
