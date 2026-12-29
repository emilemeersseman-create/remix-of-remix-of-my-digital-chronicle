import assert from "node:assert/strict";
import { test } from "node:test";
import { namingNote } from "./names";

const letters = (note: string) => [...note.matchAll(/one of ((?:[A-Z], )+[A-Z])/g)].map((m) => m[1].split(", "));

test("draws five different letters for first names and for family names", () => {
  for (const random of [() => 0, () => 0.999999, Math.random]) {
    const drawn = letters(namingNote(random));
    assert.equal(drawn.length, 2);
    for (const list of drawn) assert.equal(new Set(list).size, 5);
  }
});

test("never draws a letter that leads back to Sal, Vane, Lotte or Sarah", () => {
  for (let i = 0; i < 300; i++) assert.ok(!/[SVLE]/.test(letters(namingNote()).flat().join("")));
});

test("changes from one time to the next", () => {
  assert.ok(new Set(Array.from({ length: 20 }, () => namingNote())).size > 10);
});
