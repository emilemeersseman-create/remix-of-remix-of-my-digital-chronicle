import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { asTree, branch, branchTitle, rereadCost } from "./branches.ts";
import {
  dealingsForRecord,
  dealingsForStory,
  dealingsRules,
  mergeLeverage,
  mergeMatters,
  readLeverage,
  readMatters,
} from "./dealings.ts";
import { applyEdit, describeEdit, forget } from "./edits.ts";
import { withCheckpoint } from "./undo.ts";
import { emptyWorld, type Campaign, type Character } from "./types.ts";

const card = (name: string, aliases: string[] = []): Character => ({
  name,
  aliases,
  who: "",
  look: "",
  wants: "",
  standing: "",
  history: [],
  knows: [],
  lastSeen: "",
});

/** A campaign that was recorded every four messages; net worth tells how far the record goes. */
function played(count: number): Campaign {
  let c: Campaign = {
    id: "c1",
    title: "T",
    createdAt: 0,
    updatedAt: 0,
    summary: "",
    summarizedThrough: -1,
    world: emptyWorld(),
    setup: { persona: "p", era: "e", setting: "s", tone: "t", pace: "grounded" },
    messages: [],
  };
  for (let i = 0; i < count; i++) {
    c = {
      ...c,
      messages: [
        ...c.messages,
        { id: `m${i}`, role: i % 2 ? "user" : "assistant", content: "x".repeat(900), ts: i },
      ],
    };
    if (i % 4 === 0)
      c = {
        ...withCheckpoint(c),
        summarizedThrough: i,
        summary: `s${i}`,
        world: { ...c.world, netWorth: String(i) },
      };
  }
  return c;
}

describe("matters", () => {
  it("are added, changed and ended by id, and only open ones reach the AI", () => {
    let list = mergeMatters(
      [],
      [{ what: "Repay Bo 50 florins", who: "Bo", due: "3 May 1432" }, { who: "no text" }, null],
    );
    assert.deepEqual(list, [
      { id: "m1", what: "Repay Bo 50 florins", who: "Bo", due: "3 May 1432" },
    ]);
    list = mergeMatters(list, [{ id: "m1", due: "9 May 1432" }, { what: "Win over the guild" }]);
    assert.equal(list[0].due, "9 May 1432");
    assert.equal(list[0].what, "Repay Bo 50 florins");
    list = mergeMatters(list, [{ id: "m1", outcome: "paid" }]);
    assert.equal(list.length, 2);
    assert.doesNotMatch(dealingsForStory(list, []) + dealingsForRecord(list, []), /Repay/);
    assert.match(dealingsForRecord(list, []), /m2: Win over the guild; due: no date/);
    // It never reopens or doubles, but the same promise with a new date is a new one.
    list = mergeMatters(list, [
      { id: "m1", due: "x" },
      { what: "win over the  Guild" },
      { what: "Made and paid", outcome: "done" },
    ]);
    assert.equal(list.length, 2);
    list = mergeMatters(list, [{ what: "Repay Bo 50 florins", due: "9 June 1432" }]);
    assert.equal(list[2].id, "m3");
  });
  it("cost nothing in the story prompt when there are none", () => {
    assert.equal(dealingsForStory([], []), "");
    assert.match(dealingsRules([], [], "a long story"), /still empty/);
    assert.doesNotMatch(dealingsRules([], [], ""), /still empty/);
  });
});

describe("leverage", () => {
  it("follows card names and only adds people who know", () => {
    const cards = [card("Mira Vogel", ["Mira"]), card("Bo")];
    let list = mergeLeverage(
      [],
      [{ kind: "secret", person: "Mira", what: "She forged the will", knownBy: ["Bo", "player"] }],
      cards,
    );
    assert.deepEqual(list, [
      {
        id: "s1",
        kind: "secret",
        person: "Mira Vogel",
        what: "She forged the will",
        knownBy: ["Bo"],
      },
    ]);
    list = mergeLeverage(
      list,
      [
        { id: "s1", knownBy: ["Ana"] },
        { kind: "favour", person: "Bo", what: "You hid him" },
      ],
      cards,
    );
    assert.deepEqual(list[0].knownBy, ["Bo", "Ana"]);
    assert.match(dealingsForStory([], list), /Bo owes the player a favour: You hid him/);
    list = mergeLeverage(list, [{ id: "s2", outcome: "called in" }], cards);
    assert.doesNotMatch(dealingsForStory([], list), /You hid him/);
  });
});

describe("saved lists", () => {
  it("are repaired", () => {
    assert.deepEqual(readMatters(undefined), []);
    assert.deepEqual(
      readMatters([{ what: "a", id: "m2" }, { what: "b", id: "m2" }, 4]).map((m) => m.id),
      ["m2", "m3"],
    );
    assert.deepEqual(readLeverage([{ what: "a", person: "Bo" }])[0], {
      id: "s1",
      kind: "secret",
      person: "Bo",
      what: "a",
      knownBy: [],
    });
  });
  it("can be corrected and forgotten by id", () => {
    const m = { id: "m1", what: "a", who: "", due: "May" };
    let c: Campaign = { ...played(1), world: { ...emptyWorld(), matters: [m] } };
    const edit = {
      kind: "item",
      key: "matters",
      label: "Open matters",
      old: m,
      next: { ...m, due: "June" },
    } as const;
    c = applyEdit(withCheckpoint(c), edit);
    assert.equal(c.world.matters[0].due, "June");
    assert.equal(c.checkpoints!.at(-1)!.world.matters[0].due, "June");
    assert.doesNotMatch(describeEdit(edit), /m1/);
    assert.deepEqual(forget(c.world, ["m1"]).matters, []);
  });
});

describe("what if", () => {
  it("has the record of that moment and nothing later, from any message, and leaves the original alone", () => {
    const c = played(201);
    const before = JSON.stringify(c);
    for (let length = 1; length <= 201; length++) {
      const b = branch(c, `m${length - 1}`, "B")!;
      assert.equal(b.messages.length, length);
      assert.ok(b.summarizedThrough < length);
      assert.ok(length - 1 - b.summarizedThrough <= 24, `${length}: ${b.summarizedThrough}`);
      assert.equal(b.summary, b.summarizedThrough < 0 ? "" : `s${b.summarizedThrough}`);
      assert.ok(
        (b.checkpoints ?? []).every(
          (k) => k.summarizedThrough < b.summarizedThrough || k.summarizedThrough === -1,
        ),
      );
      assert.equal(rereadCost(c, length), 0);
    }
    assert.equal(JSON.stringify(c), before);
    assert.ok(c.checkpoints!.length < 18);
    assert.equal(branch(c, "nope", ""), null);
  });
  it("rereads the story when no earlier record is kept", () => {
    const c = {
      ...played(101),
      checkpoints: undefined,
      asides: [{ id: "a", question: "q", answer: "later", note: "" }],
    };
    const b = branch(c, "m40", "B")!;
    assert.deepEqual(
      [b.summary, b.summarizedThrough, b.world.netWorth, b.asides],
      ["", -1, "Unknown", undefined],
    );
    assert.equal(rereadCost(c, 41), 2);
  });
  it("does not learn of later corrections when it goes far back", () => {
    let c = played(101);
    c = applyEdit(c, {
      kind: "item",
      key: "keyFacts",
      label: "Key facts",
      next: "The duke is dead",
    });
    const far = branch(c, "m20", "B")!;
    assert.deepEqual([far.world.keyFacts, far.corrections], [[], []]);
    const near = branch(c, "m98", "B")!;
    assert.deepEqual([near.world.keyFacts, near.corrections!.length], [["The duke is dead"], 1]);
  });
  it("shows as a tree, also without its original", () => {
    const at = (id: string, from?: string): Campaign => ({
      ...played(1),
      id,
      branch: from ? { from, at: 1 } : undefined,
    });
    const rows = asTree([at("b2", "b1"), at("x"), at("a"), at("b1", "a"), at("lost", "gone")]);
    assert.deepEqual(
      rows.map((r) => r.campaign.id + r.depth),
      ["a0", "b11", "b22", "x0", "lost0"],
    );
    assert.equal(
      branchTitle({ ...at("a"), title: "T (what if 1)" }, [{ ...at("a"), title: "T (what if 1)" }]),
      "T (what if 2)",
    );
    assert.equal(asTree([at("p", "q"), at("q", "p")]).length, 2);
  });
});
