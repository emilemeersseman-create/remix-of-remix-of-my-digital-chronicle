import { expect, test } from "bun:test";
import { headCrop } from "./face-only";

test("the head stays in the picture, and the clothes do not", () => {
  // Measured in a portrait of 448 pixels: eyes at 38%, mouth at 60%, chin near 73%, collar near 77%.
  const eye = { upper: [[0.4, 0.38], [0.56, 0.38]], lower: [] } as never;
  const { x, y, side } = headCrop({ x: 0.5, y: 0.6, width: 0.16, eyes: [eye] }, 448);
  expect((y + side) / 448).toBeGreaterThan(0.73);
  expect((y + side) / 448).toBeLessThan(0.8);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(x).toBeGreaterThanOrEqual(0);
  expect(side / 448).toBeGreaterThan(0.6);
});
