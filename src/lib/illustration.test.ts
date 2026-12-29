import { expect, test } from "bun:test";
import { narratorOf, withNarrator } from "./campaign-narrator";
import { withVoice } from "./cast";
import { facesForPainter, justBefore, sceneForPainter } from "./illustration";
import { withPortrait } from "./portraits";
import { emptyWorld, type Campaign } from "./types";

const card = (name: string, look: string) => ({
  name, aliases: [], who: "", look, wants: "", standing: "", history: [], knows: [], lastSeen: "",
});
const start = {
  setup: { era: "1890", setting: "Antwerp" },
  world: { ...emptyWorld(), characters: [card("Clara Wouters", "Red hair"), card("Joost Maes", "Grey beard")] },
  messages: [],
} as unknown as Campaign;

test("the painter gets the faces of everyone who is there, also without a card or a name in the text", () => {
  let c = withPortrait(start, "Clara Wouters", { image: "clara", from: "uploaded" });
  c = withPortrait(c, "The ferryman", { image: "ferry", from: "painted" });
  c = withPortrait(c, "Joost Maes", { image: "joost", from: "uploaded" });
  const reply = { content: "She looks up. Joost waits.", present: ["Clara", "The ferryman", "Joost Maes"] };
  const faces = facesForPainter(c, reply);
  expect(faces.map((f) => f.image)).toEqual(["clara", "ferry", "joost"]);
  expect(facesForPainter(c, { content: "Clara looks up." }).map((f) => f.image)).toEqual(["clara"]);
  const scene = sceneForPainter(c, "Clara looks up at Joost.", faces);
  expect(scene).not.toContain("Red hair");
  expect(scene).not.toContain("Grey beard");
});

test("a chosen voice counts for a narrating character, and going back lets the app choose", () => {
  let c = withVoice(withNarrator(start, "Clara Wouters"), "clara wouters", "Some man's voice", "man");
  expect(narratorOf(c)).toMatchObject({ voice: "man", chosen: "Some man's voice" });
  c = withVoice(c, "Clara Wouters", null);
  expect(narratorOf(c)?.chosen).toBeUndefined();
});

test("the painter hears what people were wearing a moment ago", () => {
  const messages = ["I wait.", "Clara comes in, in a green coat.", "I greet her.", "She sits down."].map((content, i) => ({
    id: String(i), role: i % 2 ? ("assistant" as const) : ("user" as const), content, ts: i,
  }));
  const earlier = justBefore(messages, "3");
  expect(earlier).toContain("green coat");
  expect(earlier).not.toContain("sits down");
  expect(justBefore(messages, "0")).toBe("");
  expect(sceneForPainter(start, "She sits down.", [], earlier)).toContain("green coat");
  expect(sceneForPainter(start, "She sits down.")).not.toContain("just before");
});
