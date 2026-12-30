import { expect, test } from "bun:test";
import { entrancesIn, hasTheme, isCue, themeFor, withTheme } from "./entrances";
import { cueAt, cuesOf } from "./subtitles";
import { themeOf } from "./theme";
import { emptyWorld, type Campaign } from "./types";

const card = (name: string, more = {}) => ({
  name, aliases: [], who: "", look: "", wants: "", standing: "", history: ["a", "b", "c"], knows: [], lastSeen: "", ...more,
});
const reply = (id: string, content: string, present?: string[], more = {}) => ({ id, role: "assistant", content, ts: 0, present, ...more });
const campaign = (messages: unknown[], characters: unknown[], more = {}): Campaign =>
  ({ setup: { era: "1890", setting: "" }, world: { ...emptyWorld(), characters }, messages, ...more }) as never;

test("a melody belongs to a name, and keeps its shape when feelings change", () => {
  const clara = themeOf("Clara Wouters", { mood: "warm" });
  expect(themeOf("clara wouters ", { mood: "warm" })).toEqual(clara);
  expect(themeOf("Clara Wouters", { mood: "warm", turn: 1 })).not.toEqual(clara);
  const hostile = themeOf("Clara Wouters", { mood: "hostile" });
  expect(hostile.instrument).toBe(clara.instrument);
  expect(hostile.notes.length).toBe(clara.notes.length);
  expect(hostile.notes.map((n) => n.pitch)).not.toEqual(clara.notes.map((n) => n.pitch));
});

test("every melody is short, playable and ends at home", () => {
  for (let i = 0; i < 300; i++)
    for (const mood of ["love", "neutral", "afraid", "hostile"] as const) {
      const theme = themeOf(`Person ${i}`, { mood, voice: i % 2 ? "man" : "woman" });
      const melody = theme.notes.filter((n) => n.part === "melody");
      const bass = theme.notes.filter((n) => n.part === "bass").at(-1)!;
      expect(theme.seconds).toBeGreaterThan(6);
      expect(theme.seconds).toBeLessThan(14);
      for (const n of theme.notes) expect(n.pitch > 60 && n.pitch < 3500 && n.at >= 0 && n.long > 0).toBe(true);
      const octaves = Math.log2(melody.at(-1)!.pitch / bass.pitch);
      expect(Math.abs(octaves - Math.round(octaves))).toBeLessThan(0.001);
      expect(new Set(melody.map((n) => n.pitch)).size).toBeGreaterThan(1);
    }
});

test("someone who matters walks in only when they were away", () => {
  const people = [card("Clara Wouters"), card("Passer-by", { history: [] })];
  const c = campaign(
    [
      reply("1", "Fog.", []),
      reply("2", "A passer-by nods. Then Clara opens the door.", ["Clara", "Passer-by"]),
      reply("3", "Clara stays.", ["Clara Wouters"]),
      reply("4", "She leaves.", []),
      reply("5", "Clara is back at once.", ["Clara"]),
    ],
    people,
  );
  expect(["1", "2", "3", "4", "5"].map((id) => entrancesIn(c, id))).toEqual([[], ["Clara Wouters"], [], [], []]);
  expect(hasTheme(c, "Passer-by")).toBe(false);
  expect(entrancesIn(withTheme(c, "Clara", { play: "never" }), "2")).toEqual([]);
  expect(entrancesIn(withTheme(c, "Passer-by", { play: "always" }), "2")).toEqual(["Passer-by", "Clara Wouters"]);
  expect(themeFor(withTheme(c, "Clara", { turn: 2 }), "Clara Wouters")).not.toEqual(themeFor(c, "Clara Wouters"));
});

test("nobody walks in when it is unknown who was there before", () => {
  const c = campaign([reply("1", "Old reply."), reply("2", "Clara waits.", ["Clara"])], [card("Clara")]);
  expect(entrancesIn(c, "2")).toEqual([]);
});

test("the melody starts when their name is read, or when they speak", () => {
  const c = campaign([reply("1", "The door opens. Clara steps in.", ["Clara Wouters"]), reply("2", "She steps in.", ["Clara Wouters"])], [card("Clara Wouters")]);
  expect(isCue(c, "Clara Wouters", "1", { saying: "The door opens.", speaker: null })).toBe(false);
  expect(isCue(c, "Clara Wouters", "1", { saying: "Clara steps in.", speaker: null })).toBe(true);
  expect(isCue(c, "Clara Wouters", "1", { saying: "Good evening.", speaker: "Clara Wouters" })).toBe(true);
  expect(isCue(c, "Clara Wouters", "2", { saying: "She steps in.", speaker: null })).toBe(true);
});

test("subtitles hold every word, in pieces that fit", () => {
  const text =
    'The rain fell on the quay, and nobody came. "You are late," she said; the lamp between them hissed, went out, and left only the harbour lights on her face. He waited. Averyveryverylongwordwithoutanyspace follows here at the end of it all.';
  const cues = cuesOf(text);
  expect(cues.map((c) => c.text).join(" ")).toBe(text);
  expect(cues.every((c) => c.text.length <= 97)).toBe(true);
  expect(cues.length).toBeGreaterThan(2);
  expect(cueAt(cues, 0)).toBe(cues[0]);
  expect(cueAt(cues, cues[2].from + 3)).toBe(cues[2]);
  expect(cueAt(cues, 9999)).toBe(cues.at(-1)!);
  expect(cuesOf("x".repeat(300)).map((c) => c.text).join("")).toBe("x".repeat(300));
  expect(cuesOf("  ")).toEqual([]);
});
