import { expect, test } from "bun:test";
import { blinkAt, createLife } from "./liveliness";
import { drawEye, eyeArea, headOval, type Eye, type Pixels } from "./talking-photo";

test("a blink closes the eye fully and opens it again", () => {
  expect(blinkAt(0)).toBe(0);
  expect(blinkAt(100)).toBe(1);
  expect(blinkAt(400)).toBe(0);
});
test("a face blinks and looks aside now and then, and always looks back", () => {
  let n = 1;
  const life = createLife(() => (n = (n * 16807) % 2147483647) / 2147483647);
  let blinks = 0;
  let aside = 0;
  let closed = false;
  for (let t = 0; t < 60_000; t += 16) {
    const { shut, glance, turn } = life(t, false);
    if (shut > 0.9 && !closed) blinks++;
    closed = shut > 0.9;
    if (Math.abs(glance) > 0.03) aside += 16;
    expect(Math.abs(turn)).toBeLessThan(1.5);
    expect(Math.abs(glance)).toBeLessThan(0.08);
  }
  expect(blinks).toBeGreaterThan(8);
  expect(blinks).toBeLessThan(40);
  expect(aside).toBeGreaterThan(1000);
  expect(aside).toBeLessThan(25_000);
});

const eye: Eye = { upper: [[0.2, 0.5], [0.5, 0.4], [0.8, 0.5]], lower: [[0.2, 0.5], [0.5, 0.6], [0.8, 0.5]] };
function face(): Pixels {
  const data = new Uint8ClampedArray(100 * 100 * 4).fill(200);
  // The eyeball is dark.
  for (let y = 41; y < 59; y++) for (let x = 40; x < 60; x++) data.fill(10, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
  return { data, width: 100, height: 100 };
}
test("a closed lid covers the eye with skin, and an open one changes nothing", () => {
  const picture = face();
  const area = eyeArea(eye, 100, 100);
  const draw = (shut: number) => {
    const out = { data: new Uint8ClampedArray(area.width * area.height * 4), width: area.width, height: area.height };
    drawEye(picture, out, area, eye, shut, 0);
    return (x: number, y: number) => out.data[((y - area.y) * area.width + x - area.x) * 4];
  };
  expect(draw(0)(50, 50)).toBe(10);
  expect(draw(1)(50, 50)).toBe(200);
});
test("the oval of the head holds the eyes and the mouth", () => {
  const o = headOval({ x: 0.5, y: 0.7, width: 0.15, eyes: [eye] });
  expect(o.y - o.ry).toBeLessThan(0.4);
  expect(o.y + o.ry).toBeGreaterThan(0.75);
});
