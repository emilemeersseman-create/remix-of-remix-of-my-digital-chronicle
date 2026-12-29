import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fullCard, sceneCharacters } from "./characters.ts";
import { dealingsForStory, mergeLeverage } from "./dealings.ts";
import { splitSuggestions } from "./suggestions.ts";
import { presentNow, sceneFor, splitPresent, withWitnesses } from "./witnesses.ts";
import type { Character } from "./types.ts";

const card = (name: string, knows: string[] = []): Character => ({
  name,
  aliases: [],
  who: "",
  look: "",
  wants: "",
  standing: "",
  history: [],
  knows,
  lastSeen: "",
});
const cards = [card("Ana Smit", ["the vault code"]), card("Bo"), card("Cee")];

describe("the Present line", () => {
  it("is cut out, however it is written", () => {
    const reply =
      "She nods.\n\n---\n**What will you do?**\n- Wait\n- Go\n- Ask\n\n---\n**Present:** Ana Smit, Bo (asleep), you.";
    const { content, present } = splitPresent(reply);
    assert.deepEqual(present, ["Ana Smit", "Bo"]);
    assert.doesNotMatch(content, /Present|asleep/);
    assert.deepEqual(splitSuggestions(content), {
      story: "She nods.",
      suggestions: ["Wait", "Go", "Ask"],
    });
    assert.deepEqual(splitPresent("Dark.\nPresent: nobody").present, []);
  });
  it("is unknown when missing, not nobody", () => {
    assert.deepEqual(splitPresent("At present: nothing."), { content: "At present: nothing." });
    assert.equal(withWitnesses("Hi", {}), "Hi");
    assert.equal(withWitnesses("Hi", { present: [] }), "Hi\n\nPresent: nobody");
    assert.equal(sceneFor(cards, undefined, "Bo"), undefined);
    assert.equal(presentNow([{ id: "1", role: "assistant", content: "", ts: 0 }]), undefined);
  });
});

describe("a secret told to Ana alone", () => {
  const told = mergeLeverage(
    [],
    [{ kind: "own", what: "I poisoned the well", knownBy: ["Ana Smit"] }],
    cards,
  );
  const story = (list: typeof told, present: string[] | undefined, action = "I wait") =>
    dealingsForStory([], list, sceneFor(cards, present, action));

  it("is kept from a scene with only Bo", () => {
    const text = story(told, ["Bo"]);
    assert.doesNotMatch(text, /poison/);
    assert.match(text, /a secret that nobody in this scene knows, about the player/);
  });
  it("is shown with Ana there, saying Bo does not know", () => {
    assert.match(
      story(told, ["Ana Smit", "Bo"]),
      /poisoned the well \(known by the player, Ana Smit\)\. NOT known by Bo/,
    );
    assert.match(story(told, ["Bo"], "I walk over to Ana"), /poison/);
  });
  it("is shown to Bo once Ana told Bo", () => {
    const later = mergeLeverage(told, [{ id: "s1", knownBy: ["Bo"] }], cards);
    assert.deepEqual(later[0].knownBy, ["Ana Smit", "Bo"]);
    const text = story(later, ["Bo"]);
    assert.match(text, /poison/);
    assert.doesNotMatch(text, /NOT known/);
  });
  it("is shown when who is present is unknown", () => {
    assert.match(story(told, undefined), /poison/);
  });
});

describe("other private things", () => {
  it("a secret about someone comes up when the player turns to them, and favours always do", () => {
    const list = mergeLeverage(
      [],
      [
        { kind: "secret", person: "Cee", what: "Cee is a spy" },
        { kind: "favour", person: "Bo", what: "a bed" },
      ],
      cards,
    );
    assert.doesNotMatch(dealingsForStory([], list, sceneFor(cards, ["Bo"], "I wait")), /spy/);
    assert.match(
      dealingsForStory([], list, sceneFor(cards, ["Cee"], "I ask Cee")),
      /spy[\s\S]*NOT known by Cee[\s\S]*a bed/,
    );
  });
  it("what an absent person knows is left off their card", () => {
    const recent = [{ content: "Bo asks after Ana Smit." }];
    assert.doesNotMatch(sceneCharacters(cards, recent, "I shrug", ["Bo"]), /vault/);
    assert.match(sceneCharacters(cards, recent, "I shrug"), /vault/);
    assert.match(fullCard(cards[0]), /vault/);
  });
});
