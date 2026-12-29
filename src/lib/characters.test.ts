import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { describeCharacters, mergeCharacters, mergePeople, namedIn, readCharacters, readUpdates, sceneCharacters } from "./characters";
import { FILL_BATCH, nextCardBatch } from "./memory";
import type { ChatMessage } from "./types";

const people = (...names: string[]) => mergeCharacters([], names.map((name) => ({ name })));

describe("character cards", () => {
  test("someone the AI leaves out keeps their card", () => {
    const cards = mergeCharacters(people("Marta", "Otto"), [{ name: "Otto", standing: "hostile" }]);
    assert.deepEqual(cards.map((c) => c.name).sort(), ["Marta", "Otto"]);
  });

  test("moments add up, and blanks do not erase what is known", () => {
    let cards = mergeCharacters([], readUpdates([{ name: "Marta", look: "tall, hoarse voice", history: ["Lent you 5 gulden"] }]));
    cards = mergeCharacters(cards, readUpdates([{ name: "marta", look: "", history: ["Lent you 5 gulden", "Forgave the debt"] }]));
    assert.equal(cards.length, 1);
    assert.equal(cards[0].look, "tall, hoarse voice");
    assert.deepEqual(cards[0].history, ["Lent you 5 gulden", "Forgave the debt"]);
  });

  test("a renamed character stays findable, and never takes over another card", () => {
    const cards = mergeCharacters(people("Marta", "Otto"), [
      { name: "Marta", newName: "Marta Vogel" },
      { name: "Marta", history: ["Came back"] },
      { name: "Otto", newName: "Marta Vogel" },
    ]);
    assert.deepEqual(cards.map((c) => c.name).sort(), ["Marta Vogel", "Otto"]);
    assert.deepEqual(cards.find((c) => c.name === "Marta Vogel")?.history, ["Came back"]);
  });

  test("malformed cards from the AI or a file are skipped or repaired", () => {
    assert.deepEqual(readCharacters(undefined), []);
    const cards = readCharacters([null, "x", { who: "nameless" }, { name: "Otto", history: "One moment", look: 3 }]);
    assert.equal(cards.length, 1);
    assert.deepEqual({ ...cards[0], ...{ name: "Otto", history: ["One moment"], look: "", aliases: [] } }, cards[0]);
  });

  test("a person's relationship line moves to the card, groups stay", () => {
    const old = { characters: [], relationships: [{ label: "Marta", value: "trusts you" }, { label: "Guild", value: "wary" }] };
    const first = mergePeople(old, [{ name: "Marta" }]);
    assert.deepEqual(first.relationships, [{ label: "Guild", value: "wary" }]);
    assert.equal(first.characters[0].standing, "trusts you");
    const second = mergePeople(first, [], [{ label: "Marta", value: "furious" }, { label: "Guild", value: "allied" }]);
    assert.equal(second.characters[0].standing, "furious");
    assert.deepEqual(second.relationships, [{ label: "Guild", value: "allied" }]);
  });
});

describe("who is in the scene", () => {
  const names = (cards: ReturnType<typeof people>, story: string, player = "") => namedIn(cards, story, player).map((i) => cards[i].name);

  test("first names and typed lower case count, a shared surname does not", () => {
    const family = people("Amschel Rothschild", "Nathan Rothschild", "Herr Weiss");
    assert.deepEqual(names(family, "The Rothschild house was quiet. Nathan smiled."), ["Nathan Rothschild"]);
    assert.deepEqual(names(family, "", "i ask weiss about it"), ["Herr Weiss"]);
  });

  test("only whole words match", () => {
    assert.deepEqual(names(people("Ann", "Émile"), "The Annex was cold. Émilet left."), []);
    assert.deepEqual(names(people("Émile"), "**Émile**, laughing"), ["Émile"]);
  });

  test("named people get a full card, others one line", () => {
    const cards = mergeCharacters([], [{ name: "Marta", look: "hoarse voice", who: "innkeeper" }, { name: "Otto", look: "scarred", who: "smuggler" }]);
    const shown = sceneCharacters(cards, [{ content: "Marta pours a beer." }], "I drink");
    assert.ok(shown.includes("hoarse voice"));
    assert.ok(shown.includes("- Otto: smuggler"));
    assert.ok(!shown.includes("scarred"));
  });

  test("a huge cast still lists every name", () => {
    const cards = people(...Array.from({ length: 200 }, (_, i) => `Person${i}`));
    const shown = describeCharacters(cards, []);
    assert.equal(cards.every((c) => new RegExp(`${c.name}\\b`).test(shown)), true);
  });
});

test("older campaigns are read once, in order, without gaps", () => {
  const messages = Array.from({ length: 400 }, (_, i) => ({ id: `${i}`, role: "user", content: "", ts: i }) as ChatMessage);
  let charactersThrough: number | undefined;
  const read: string[] = [];
  for (let b = nextCardBatch({ messages, summarizedThrough: 387 }); b; b = nextCardBatch({ messages, summarizedThrough: 387, charactersThrough })) {
    assert.ok(b.messages.length <= FILL_BATCH);
    read.push(...b.messages.map((m) => m.id));
    charactersThrough = b.through;
  }
  assert.deepEqual(read, messages.slice(0, 388).map((m) => m.id));
  assert.equal(nextCardBatch({ messages: [], summarizedThrough: -1 }), null);
});
