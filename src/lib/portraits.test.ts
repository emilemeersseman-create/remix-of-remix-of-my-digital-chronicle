import { expect, test } from "bun:test";
import { personForPainter, portraitOf, withPortrait } from "./portraits";
import { emptyWorld, type Campaign, type Character } from "./types";

const clara: Character = {
  name: "Clara Wouters",
  aliases: ["the lace widow"],
  who: "A lace trader",
  look: "Auburn hair in a bun",
  wants: "To ruin Joost",
  standing: "Trusts you",
  history: [],
  knows: ["Joost forged the ledger"],
  lastSeen: "",
};
const c = {
  setup: { era: "1890", setting: "Antwerp", persona: "", tone: "", pace: "grounded" },
  world: { ...emptyWorld(), characters: [clara] },
} as unknown as Campaign;
const face = { image: "data:image/jpeg;base64,AA", from: "uploaded" as const };

test("a portrait is found by any name, and survives a new name", () => {
  const given = withPortrait(c, "the lace widow", face);
  expect(portraitOf(given, "Clara Wouters")).toEqual(face);
  const renamed = {
    ...given,
    world: {
      ...given.world,
      characters: [{ ...clara, name: "Clara Maes", aliases: ["Clara Wouters", "the lace widow"] }],
    },
  };
  expect(portraitOf(renamed, "Clara Maes")).toEqual(face);
  expect(portraitOf(withPortrait(renamed, "Clara Maes", null), "Clara Maes")).toBeUndefined();
});

test("the painter hears about looks, never about secrets or plans", () => {
  const text = personForPainter(c, "Clara Wouters");
  expect(text).toContain("Auburn hair");
  expect(text).toContain("1890, Antwerp");
  expect(text).not.toContain("forged");
  expect(text).not.toContain("ruin");
});
