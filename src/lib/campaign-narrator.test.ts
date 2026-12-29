import { expect, test } from "bun:test";
import {
  guessVoice,
  narratorOf,
  possibleNarrators,
  withLips,
  withNarrator,
  withNarratorPicture,
  withSamePicture,
} from "./campaign-narrator";
import { withPortrait } from "./portraits";
import { emptyWorld, type Campaign } from "./types";

const card = (name: string, who: string) => ({
  name,
  aliases: [],
  who,
  look: "",
  wants: "",
  standing: "",
  history: [],
  knows: [],
  lastSeen: "",
});
const start = {
  world: {
    ...emptyWorld(),
    characters: [card("Clara Wouters", "Her father's lace trader"), card("Joost Maes", "")],
  },
  messages: [
    { id: "1", role: "assistant", content: "**Joost** lights his pipe. He waits.", ts: 0 },
  ],
} as unknown as Campaign;
const mouth = { x: 0.5, y: 0.6, width: 0.2 };

test("a character narrates with the portrait, and follows it when it changes", () => {
  let c = withNarrator(start, "Clara Wouters");
  expect(narratorOf(c)?.face).toBeNull();
  c = withPortrait(c, "Clara Wouters", { image: "a", from: "painted" });
  c = withLips(c, "a", mouth);
  expect(narratorOf(c)?.face).toEqual({ kind: "photo", image: "a", mouth });
  c = withPortrait(c, "Clara Wouters", { image: "b", from: "painted" });
  // The lips of the old picture are not used for the new one.
  expect(narratorOf(c)?.face).toEqual({ kind: "photo", image: "b", mouth: undefined });
});

test("a different picture for the narrator leaves the portrait alone", () => {
  let c = withPortrait(withNarrator(start, "Clara Wouters"), "Clara Wouters", {
    image: "a",
    from: "painted",
  });
  c = withNarratorPicture(c, "z", mouth);
  expect(narratorOf(c)).toMatchObject({ own: true, face: { image: "z", mouth } });
  expect(Object.values(c.portraits!)[0].image).toBe("a");
  expect(narratorOf(withSamePicture(c))).toMatchObject({ own: false, face: { image: "a" } });
});

test("the first picture is for the character too", () => {
  const c = withNarratorPicture(withNarrator(start, "Joost Maes"), "j");
  expect(narratorOf(c)).toMatchObject({ own: false, face: { image: "j" } });
  expect(Object.values(c.portraits!)[0].image).toBe("j");
});

test("voices are guessed, and the app's own narrator comes back", () => {
  expect(guessVoice(start, "Clara Wouters")).toBe("woman");
  expect(guessVoice(start, "Joost Maes")).toBe("man");
  expect(possibleNarrators(start)).toEqual(["Joost Maes", "Clara Wouters"]);
  expect(narratorOf(withNarrator(withNarrator(start, "Joost Maes"), null))).toBeNull();
});
