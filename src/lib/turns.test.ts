import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { backupName, oldBackups } from "./backup-files.ts";
import { applyEdit, correctionsSince, forget } from "./edits.ts";
import { oocNotes, playerWord, splitAnswer, withOocRulings } from "./ooc.ts";
import { rewind, undoLastAction, withCheckpoint, withoutLastReply } from "./undo.ts";
import { emptyWorld, type Campaign, type Character, type ChatMessage } from "./types.ts";

const msg = (i: number): ChatMessage => ({
  id: `m${i}`,
  role: i % 2 ? "user" : "assistant",
  content: `text ${i}`,
  ts: i,
});
const card = (name: string): Character => ({
  name,
  aliases: [],
  who: "",
  look: "",
  wants: "",
  standing: "wary",
  history: [],
  knows: [],
  lastSeen: "",
});
const campaign = (count: number): Campaign => ({
  id: "c1",
  title: "T",
  createdAt: 0,
  updatedAt: 0,
  summary: "s0",
  summarizedThrough: -1,
  world: { ...emptyWorld(), netWorth: "100" },
  setup: { persona: "p", era: "e", setting: "s", tone: "t", pace: "grounded" },
  messages: Array.from({ length: count }, (_, i) => msg(i)),
});
const fold = (c: Campaign, through: number, netWorth: string): Campaign => ({
  ...withCheckpoint(c),
  world: { ...c.world, netWorth },
  summary: `s${through}`,
  summarizedThrough: through,
});

describe("OOC notes", () => {
  it("reads notes with brackets inside, any case, several, or never closed", () => {
    assert.deepEqual(
      oocNotes("I nod. (OOC: Remove Bo (the cook), no reason needed.) (ooc - be brief)"),
      ["Remove Bo (the cook), no reason needed.", "be brief"],
    );
    assert.deepEqual(oocNotes("(OOC: use ducats"), ["use ducats"]);
    assert.deepEqual(oocNotes("I nod (slowly). (OOC:)"), []);
  });
  it("become rulings the AI sees above everything", () => {
    const m = { ...msg(1), content: "(OOC: use ducats)" };
    const c = withOocRulings(campaign(1), m);
    assert.deepEqual(
      c.rulings?.map((r) => [r.text, r.messageId]),
      [["use ducats", "m1"]],
    );
    assert.match(playerWord(["use ducats"], []), /outranks EVERY[\s\S]*• use ducats/);
  });
  it("splits the story note from an answer", () => {
    assert.deepEqual(splitAnswer("Florins.\n\n**STORY NOTE:** Money is in florins."), {
      answer: "Florins.",
      note: "Money is in florins.",
    });
    assert.deepEqual(splitAnswer("Yes.\nSTORY NOTE: none"), { answer: "Yes.", note: "" });
    assert.deepEqual(splitAnswer("Yes."), { answer: "Yes.", note: "" });
  });
});

describe("undo", () => {
  it("takes back the action, its reply, its rulings and the money it moved", () => {
    let c = fold(campaign(3), 2, "200");
    c = {
      ...c,
      messages: [...c.messages, msg(3), msg(4)],
      rulings: [
        { id: "a", text: "keep", ts: 0 },
        { id: "b", text: "gone", ts: 0, messageId: "m3" },
      ],
    };
    c = fold(c, 4, "50");
    const back = undoLastAction(c)!;
    assert.equal(back.messages.length, 3);
    assert.equal(back.world.netWorth, "200");
    assert.equal(back.summarizedThrough, 2);
    assert.deepEqual(
      back.rulings?.map((r) => r.text),
      ["keep"],
    );
    const again = undoLastAction(back)!;
    assert.equal(again.world.netWorth, "100");
    assert.equal(again.messages.length, 1);
    assert.equal(undoLastAction(again), null);
  });
  it("leaves the record alone when it does not cover the undone messages", () => {
    const c = fold(campaign(9), 2, "200");
    assert.equal(undoLastAction(c)!.world.netWorth, "200");
  });
  it("refuses rather than leaving undone events in the record", () => {
    assert.equal(undoLastAction({ ...campaign(5), summarizedThrough: 4 }), null);
    assert.equal(rewind(campaign(5), 5), null);
  });
  it("drops only the reply for a retry, and nothing for an unanswered action", () => {
    assert.equal(withoutLastReply(campaign(5))!.messages.length, 4);
    const failed = campaign(4);
    assert.equal(withoutLastReply(failed), failed);
  });
});

describe("corrections", () => {
  it("survive an undo and reach the AI while older messages contradict them", () => {
    let c = fold(campaign(3), 2, "100");
    c = applyEdit(c, {
      kind: "field",
      key: "netWorth",
      label: "Net worth",
      old: "100",
      next: "900",
    });
    assert.equal(c.world.netWorth, "900");
    assert.equal(rewind(c, 1)!.world.netWorth, "900");
    assert.deepEqual(correctionsSince(c, 0), ['Net worth is "900", not "100".']);
    assert.deepEqual(correctionsSince(c, 3), []);
  });
  it("change one part of a card and leave the rest of an older version", () => {
    const old = card("Mira");
    let c: Campaign = { ...campaign(3), world: { ...emptyWorld(), characters: [old] } };
    c = withCheckpoint(c);
    const now = { ...old, standing: "friendly" };
    c = { ...c, world: { ...c.world, characters: [now] } };
    c = applyEdit(c, {
      kind: "item",
      key: "characters",
      label: "Characters",
      old: now,
      next: { ...now, who: "a smith" },
    });
    assert.deepEqual(c.world.characters, [{ ...now, who: "a smith" }]);
    assert.deepEqual(c.checkpoints![0].world.characters, [{ ...old, who: "a smith" }]);
    c = applyEdit(c, {
      kind: "item",
      key: "characters",
      label: "Characters",
      old: c.world.characters[0],
    });
    assert.deepEqual(c.world.characters, []);
  });
  it("forget only what is named exactly", () => {
    const world = { ...emptyWorld(), characters: [card("Mira"), card("Bo")], keyFacts: ["a", "b"] };
    const next = forget(world, ["Bo", "a", 3]);
    assert.deepEqual([next.characters.map((c) => c.name), next.keyFacts], [["Mira"], ["b"]]);
    assert.equal(forget(world, undefined), world);
  });
});

describe("backup files", () => {
  it("keeps seven days per campaign and never touches other files", () => {
    const at = (d: number) =>
      backupName({
        id: "ABCD-1234-x",
        title: "A Medici Banker!",
        updatedAt: new Date(2026, 11, d).getTime(),
      });
    assert.equal(at(9), "A-Medici-Banker-abcd1234.2026-12-09.chronicle.json".toLowerCase());
    const own = Array.from({ length: 9 }, (_, i) => at(i + 1));
    assert.deepEqual(
      oldBackups([...own, "notes.txt", "x-ffffffff.2020-01-01.chronicle.json"], "ABCD-1234-x"),
      [at(2), at(1)],
    );
  });
});
