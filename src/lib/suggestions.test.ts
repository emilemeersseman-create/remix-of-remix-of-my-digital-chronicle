import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { splitSuggestions, withSuggestion } from "./suggestions.ts";

const ledger = "---\n- **Location**: Ghent\n- **Funds**: 5 florins";
const ask = '**What will you do?**\n- I ask **Mira**: "Who sent you?"\n- I leave.\n- I wait.';
const picks = ['I ask Mira: "Who sent you?"', "I leave.", "I wait."];

describe("suggested actions", () => {
  it("takes the list out of the story and leaves the ledger", () => {
    assert.deepEqual(splitSuggestions(`The door opens.\n\n${ledger}\n\n---\n${ask}`), {
      story: `The door opens.\n\n${ledger}`,
      suggestions: picks,
    });
  });
  it("finds the list when it comes before the ledger", () => {
    assert.deepEqual(splitSuggestions(`The door opens.\n\n${ask}\n\n${ledger}`), {
      story: `The door opens.\n\n${ledger}`,
      suggestions: picks,
    });
  });
  it("reads numbered lists with blank lines, and offers at most three", () => {
    const text = "Rain.\n\n### What will you do?\n\n1. One\n\n2. Two\n\n3. Three\n\n4. Four";
    assert.deepEqual(splitSuggestions(text), {
      story: "Rain.",
      suggestions: ["One", "Two", "Three"],
    });
  });
  it("never mistakes the ledger or plain speech for suggestions", () => {
    for (const text of [
      "The door opens.",
      "What will you do?\n\n- **Location**: Ghent\n- **Time**: Dusk",
      '"What will you do?" she asks.\n\nRain falls.',
    ])
      assert.deepEqual(splitSuggestions(text), { story: text, suggestions: [] });
  });
});

describe("pressing a suggestion", () => {
  it("fills an empty box and swaps one suggestion for another", () => {
    assert.equal(withSuggestion("", "I wait.", picks), "I wait.");
    assert.equal(withSuggestion("I leave.", "I wait.", picks), "I wait.");
  });
  it("keeps what the player typed", () => {
    assert.equal(withSuggestion("I smile. ", "I wait.", picks), "I smile. I wait.");
  });
});
