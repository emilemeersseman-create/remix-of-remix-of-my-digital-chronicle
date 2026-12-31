import { expect, test } from "bun:test";
import { castable } from "./cast";
import { isOwn, sampleReader, type OwnVoice, soundAhead } from "./own-voices";
import { selectFemaleVoice, voicesOf } from "./speech";

const own = (lang: string): OwnVoice => ({
  own: true,
  id: "test",
  name: "Test Voice",
  lang,
  localService: true,
  default: false,
  voiceURI: `own:test:${lang}`,
});
const edge = { name: "Microsoft Ava Online (Natural) - English (United States)", lang: "en-US" };

test("samples survive being cut at any byte", () => {
  const wav = new Uint8Array(44 + 8);
  new DataView(wav.buffer).setInt16(44, 16384, true);
  new DataView(wav.buffer).setInt16(48, -32768, true);
  for (const size of [1, 3, 7, 45, 52]) {
    const read = sampleReader();
    const samples: number[] = [];
    for (let i = 0; i < wav.length; i += size) samples.push(...read(wav.slice(i, i + size)));
    expect(samples).toEqual([0.5, 0, -1, 0]);
  }
});

test("an own voice reads only when it is chosen, and only its own language", () => {
  const voices = [own("nl-NL"), own("en-US"), edge];
  expect(selectFemaleVoice(voices, null, "en")).toBe(edge);
  const chosen = selectFemaleVoice(voices, "Test Voice", "nl")!;
  expect(isOwn(chosen) && chosen.lang).toBe("nl-NL");
  expect(voicesOf(voices, "en", "man")).toEqual([]);
  expect(castable(voices, "en", "woman")).toEqual([edge]);
});

test("a busy computer gets more sound ready before it plays, but never makes anyone wait long", () => {
  expect(soundAhead(10, 2.4, 1)).toBe(0.25);
  expect(soundAhead(4, 1, 1)).toBeGreaterThan(0.5);
  // Five seconds of waiting.
  expect(soundAhead(20, 0.4, 1)).toBeCloseTo(2);
  // Nothing is left to be made.
  expect(soundAhead(0, 0.3, 1)).toBe(0.25);
});
