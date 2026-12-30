import { expect, test } from "bun:test";
import { facesNow, feelingsNow, isChild, moodNow, toneOf } from "./feelings";
import { withMoods, withPortrait } from "./portraits";
import { readReply } from "./speakers";
import { emptyWorld, type Campaign, type Character } from "./types";

const card = (name: string, more: Partial<Character> = {}): Character => ({
  name,
  aliases: [],
  who: "",
  look: "",
  wants: "",
  standing: "",
  history: [],
  knows: [],
  lastSeen: "",
  ...more,
});
const cards = [
  card("Clara Wouters", {
    who: "A lace trader, mother of a child",
    born: "1860",
    standing: "Trusts you",
  }),
  card("Joost Maes", { standing: "Hates you" }),
  card("Pim", { who: "A baker's boy", standing: "Adores you" }),
];
const campaign = (reply: string, characters = cards) =>
  ({
    setup: { era: "1890", setting: "Antwerp" },
    world: { ...emptyWorld(), characters, currentDate: "3 May 1890" },
    messages: [{ id: "1", role: "assistant", ts: 0, ...readReply(reply) }],
  }) as unknown as Campaign;
const feel = (reply: string) => Object.fromEntries(feelingsNow(campaign(reply)));

test("a line's mark or the words around it show on the face", () => {
  expect(feel('[[Clara Wouters|w|sad]]"He is gone."')).toEqual({ "clara wouters": "sad" });
  expect(feel('[[Joost|m]]"Get out!" he shouts.')).toEqual({ "joost maes": "angry" });
  expect(feel('[[Clara|w|whisper]]"Come in."')).toEqual({});
});

test("what the story says about a face goes to the right person", () => {
  expect(feel("Clara smiles at Joost, who glares at her.")).toEqual({
    "clara wouters": "happy",
    "joost maes": "angry",
  });
  expect(feel('[[Clara|w]]"Go," she says with tears in her eyes.')).toEqual({
    "clara wouters": "sad",
  });
  expect(feel("Clara opent de deur. Ze glimlacht.")).toEqual({ "clara wouters": "happy" });
  expect(feel("Joost kijkt op en verbleekt.")).toEqual({ "joost maes": "afraid" });
  expect(feel("Clara watches while you laugh.")).toEqual({});
  expect(feel("Clara does not smile. Joost gives a cold smile. Clara smiles thinly.")).toEqual({});
  expect(feel('[[Clara|w]]"Sit," she says. He laughs.')).toEqual({});
  expect(feel('Clara nods. "I am afraid Joost laughed," a voice says.')).toEqual({});
});

test("the last feeling in a reply counts", () => {
  expect(feel("Clara laughs. Then the door slams, and Clara trembles.")).toEqual({
    "clara wouters": "afraid",
  });
});

test("without a word in the story, the card tells", () => {
  const c = campaign("Nothing happens.\n\nPresent: Clara Wouters, Joost Maes");
  expect(moodNow(c, "Clara Wouters")).toBe("happy");
  expect(moodNow(c, "Joost Maes")).toBe("angry");
  expect(moodNow(c, "A stranger")).toBeNull();
});

test("children are known by their card, and are never flirty", () => {
  const c = campaign('[[Pim|m|seductive]]"Bread?"');
  expect(isChild(c, "Pim")).toBe(true);
  expect(isChild(c, "Clara Wouters")).toBe(false);
  expect(isChild(c, "Joost Maes")).toBe(false);
  expect(moodNow(c, "Pim")).toBeNull();
  const aged = campaign("", [
    card("Ann", { who: "A girl, aged 15" }),
    card("Bea", { who: "Bar girl, 34 years old" }),
  ]);
  expect(isChild(aged, "Ann")).toBe(true);
  expect(isChild(aged, "Bea")).toBe(false);
});

test("the picture for the mood is shown, or else the normal one", () => {
  const start = withPortrait(campaign("Clara weeps.\n\nPresent: Clara Wouters"), "Clara Wouters", {
    image: "normal",
    from: "uploaded",
  });
  expect(facesNow(start)("Clara Wouters")?.image).toBe("normal");
  const c = withMoods(start, "Clara Wouters", "normal", () => ({
    sad: { image: "sad", from: "painted" },
    angry: { image: "angry", from: "painted" },
  }));
  expect(facesNow(c)("Clara Wouters")?.image).toBe("sad");
  expect(facesNow(c)("Clara Wouters", "angry")?.image).toBe("angry");
  expect(facesNow(c)("Clara Wouters", "afraid")?.image).toBe("normal");
  // A set that was painted from an older face is not used.
  expect(withMoods(c, "Clara Wouters", "older", () => ({}))).toBe(c);
});

test("the narrator's face follows the passage", () => {
  expect(toneOf("She weeps, and tears run down her cheeks.")).toBe("sad");
  expect(toneOf("The ship leaves at noon.")).toBeNull();
  expect(toneOf("He laughs. She weeps.")).toBeNull();
});
