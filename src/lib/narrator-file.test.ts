import { expect, test } from "bun:test";
import {
  isNarratorFile,
  narratorFile,
  narratorFileName,
  narratorFromFile,
  type PicturedFace,
} from "./narrator-file";

const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 9, 200, 255, 0xff, 0xd9];
const image = `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
const face: PicturedFace = { kind: "painted", image, mouth: { x: 0.5, y: 0.6, width: 0.2 } };

test("a saved narrator comes back the same, with her lips", () => {
  expect(narratorFromFile(narratorFile(face))).toEqual(face);
  const still: PicturedFace = { kind: "photo", image };
  expect(narratorFromFile(narratorFile(still))).toEqual(still);
  expect(isNarratorFile(narratorFileName(face))).toBe(true);
});

test("other pictures work too, and other files are refused", () => {
  expect(narratorFromFile(Uint8Array.from(bytes))).toEqual({ kind: "photo", image });
  expect(narratorFromFile(new TextEncoder().encode("{}"))).toBeNull();
  expect(isNarratorFile("medici-1f2e3d4c.2026-12-29.chronicle.json")).toBe(false);
});
