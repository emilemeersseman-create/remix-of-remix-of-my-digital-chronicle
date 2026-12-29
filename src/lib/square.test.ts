import { expect, test } from "bun:test";
import { fitCrop, startCrop } from "./square";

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
