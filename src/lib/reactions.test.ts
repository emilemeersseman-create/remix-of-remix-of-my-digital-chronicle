import assert from "node:assert/strict";
import { test } from "node:test";
import { fullCard, mergeCharacters, readCharacters, readUpdates } from "./characters";

const card = { name: "Lena Vogel", who: "Baker", standing: "polite but wary" };

test("a card from before has no nature and stays valid", () => {
  const [c] = readCharacters([card]);
  assert.equal(c.nature, undefined);
  assert.ok(!fullCard(c).includes("Nature"));
});

test("nature is added to an old card, shown to the AI, and kept by later updates", () => {
  const nature = "Proud and devout, happily married. Despises flattery.";
  const first = mergeCharacters(readCharacters([card]), readUpdates([{ name: "Lena Vogel", nature }]));
  const later = mergeCharacters(first, readUpdates([{ name: "Lena Vogel", standing: "annoyed", nature: "" }]));
  assert.equal(later.length, 1);
  assert.equal(later[0].nature, nature);
  assert.equal(later[0].standing, "annoyed");
  assert.match(fullCard(later[0]), /- Nature: Proud and devout/);
});
