import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MOST_NOTES, boxFile, boxNote, offeredPictures, ownPictures, readPicture, shownIn, splitPicture, waitingPictures, withoutShown } from "./picture-box.ts";
import { fromCampaigns, withPicture } from "./picture-collection.ts";
import { keptFromFile, missingFrom } from "./starting-points.ts";
import { branch } from "./branches.ts";
import { keptPictures } from "./album.ts";
import { readReply } from "./speakers.ts";
import { withoutLastReply } from "./undo.ts";
import { emptyWorld, type BoxPicture, type Campaign, type ChatMessage, type ShownPicture } from "./types.ts";

const pic = (id: string, note = `note ${id}`, again = false): BoxPicture => ({ id, note, file: `${id}.jpg`, ...(again && { again }) });
const said = (id: string, shown?: ShownPicture, content = "A scene."): ChatMessage => ({ id, role: "assistant", ts: 0, content, ...(shown && { shown }) });
const action = (id: string, content = "I go on."): ChatMessage => ({ id, role: "user", ts: 0, content });
const campaign = (box: BoxPicture[], messages: ChatMessage[] = []): Campaign => ({
  id: "c1", title: "T", createdAt: 0, updatedAt: 0, summary: "", summarizedThrough: -1, messages, box,
  world: emptyWorld(), setup: { persona: "p", era: "e", setting: "s", tone: "t", pace: "grounded" },
});
const ids = (c: Campaign) => waitingPictures(c).map((p) => p.id);
const many = (n: number) => Array.from({ length: n }, (_, i) => said(`x${i}`));

describe("which pictures wait", () => {
  it("leaves out pictures without a note and pictures already shown", () => {
    assert.deepEqual(ids(campaign([pic("a"), pic("b", "  "), pic("c")], [said("r1", { id: "a" }), ...many(9)])), ["c"]);
    assert.deepEqual(waitingPictures({ ...campaign([]), box: undefined }), []);
  });
  it("lets a picture come again, but not at once", () => {
    const box = [pic("a", "the inn", true)];
    assert.deepEqual(ids(campaign(box, [said("r1", { id: "a" }), ...many(5)])), []);
    assert.deepEqual(ids(campaign(box, [said("r1", { id: "a" }), ...many(6)])), ["a"]);
  });
  it("brings a picture back later when it was taken out of a reply", () => {
    const c = withoutShown(campaign([pic("a")], [said("r1", { id: "a" })]), "r1");
    assert.equal(shownIn(c.messages[0], ownPictures(c)), undefined);
    assert.deepEqual(ids(c), []);
    assert.deepEqual(ids({ ...c, messages: [...c.messages, ...many(6)] }), ["a"]);
  });
  it("frees a picture when its reply is written again or left out of a what-if path", () => {
    const c = campaign([pic("a")], [said("r0"), action("u"), said("r1", { id: "a" })]);
    assert.deepEqual(ids(c), []);
    assert.deepEqual(ids(withoutLastReply(c)!), ["a"]);
    assert.deepEqual(ids(branch(c, "r0", "x")!), ["a"]);
  });
  it("sends the likely ones when there are many, and lets the rest take turns", () => {
    const box = Array.from({ length: 60 }, (_, i) => pic(`p${i}`, i === 57 ? "The lighthouse of Ostend" : `Thing${i}`));
    const c = campaign(box, [said("r"), action("u", "I walk to the lighthouse")]);
    assert.equal(ids(c).length, MOST_NOTES);
    assert.equal(ids(c)[0], "p57");
    const seen = new Set([0, 1, 2, 3].flatMap((n) => ids({ ...c, messages: [...many(n), action("u")] })));
    assert.equal(seen.size, 60);
  });
});

describe("the storyteller's line", () => {
  const box = [pic("a"), pic("b")];
  const end = "\n\n---\n**What will you do?**\n- One\n- Two\n- Three\n\n";
  it("is cut out, with the place and witnesses still read", () => {
    const { content, shown } = splitPicture(`You arrive.${end}Picture: 2\nPlace: Gate, Ghent\nPresent: Clara`, box);
    assert.deepEqual(shown, { id: "b" });
    const read = readReply(content);
    assert.deepEqual([read.place, read.present], ["Gate, Ghent", ["Clara"]]);
    assert.doesNotMatch(read.content, /Picture/);
  });
  it("is understood in other shapes", () => {
    assert.deepEqual(splitPicture(`A.${end}**Picture:** 1, from **Clara Vos**.\nPresent: Clara`, box).shown, { id: "a", by: "Clara Vos" });
    assert.deepEqual(splitPicture(`A.${end}Present: Clara\nPicture: #2`, box).shown, { id: "b" });
    assert.deepEqual(splitPicture(`A.${end}Picture: 1, from the player\nPresent: nobody`, box).shown, { id: "a" });
  });
  it("shows nothing for none or an unknown number, and still goes", () => {
    for (const line of ["Picture: none", "Picture: 7", "Picture: 0", "Picture:"]) {
      const r = splitPicture(`A.${end}${line}\nPresent: nobody`, box);
      assert.equal(r.shown, undefined, line);
      assert.doesNotMatch(r.content, /Picture/, line);
    }
  });
  it("is found wherever it stands", () => {
    const cases: [string, ShownPicture, string][] = [
      [`Picture: 2\n\nYou arrive.${end}Present: nobody`, { id: "b" }, "You arrive."],
      [`You arrive.\n\nPicture: 2, from Clara\n\n---\n- **Location**: Gate${end}Present: Clara`, { id: "b", by: "Clara" }, "You arrive."],
      [`She sends it. [[Picture: 1, from Clara]]${end}Present: Clara`, { id: "a", by: "Clara" }, "She sends it."],
      [`She sends it (Picture 2).${end}Present: Clara`, { id: "b" }, "She sends it."],
      [`She sends it.\n[Photo 1]${end}Present: Clara`, { id: "a" }, "She sends it."],
      [`She sends it.\n\n![Picture 2](picture2.jpg)${end}Present: Clara`, { id: "b" }, "She sends it."],
      [`Ze stuurt hem.\n\nFoto: 1, van Clara${end}Present: Clara`, { id: "a", by: "Clara" }, "Ze stuurt hem."],
    ];
    for (const [text, shown, start] of cases) {
      const r = splitPicture(text, box);
      assert.deepEqual(r.shown, shown, text);
      assert.ok(r.content.trim().startsWith(start), r.content);
      assert.doesNotMatch(r.content, /picture|photo|foto|\[/i);
    }
  });
  it("leaves the story alone", () => {
    for (const text of ["A.\nPicture: a man with a hat.\nPresent: nobody", "Picture 2 men at the bar.", "The photo (1921) is torn.", "Plain."])
      assert.deepEqual(splitPicture(text, box), { content: text });
  });
});

describe("pictures the player sent in the story", () => {
  const c = campaign([], [
    { ...action("u1", "This is my castle"), pictures: [{ path: "p1", id: "p1", name: "c.jpg", description: "A grey castle with two round towers." }] as never },
    said("r1"), action("u2", "I go on."),
  ]);
  it("can come back, but not at once unless asked for", () => {
    assert.deepEqual(offeredPictures(c).map((o) => o.id), ["p1"]);
    assert.match(offeredPictures(c)[0].note, /sent this one before.*my castle.*two round towers/);
    const shown = { ...c, messages: [...c.messages, said("r2", { id: "p1" }), action("u3", "I go on.")] };
    assert.ok(shownIn(shown.messages[3], ownPictures(shown)));
    assert.deepEqual(offeredPictures(shown), []);
    assert.equal(offeredPictures({ ...shown, messages: [...shown.messages.slice(0, -1), action("u3", "Send me that photo again")] }).length, 1);
  });
  it("are not offered with the very action that sends them", () => {
    assert.deepEqual(offeredPictures({ ...c, messages: c.messages.slice(0, 1) }), []);
  });
  it("lets a picture from the box come again when asked for", () => {
    const b = campaign([pic("a", "Clara's garden")], [said("r1", { id: "a" }), action("u", "Show me it again")]);
    assert.deepEqual(offeredPictures(b).map((o) => o.id), ["a"]);
    assert.deepEqual(offeredPictures({ ...b, messages: [b.messages[0], action("u", "I leave.")] }), []);
  });
});

describe("a picture the storyteller forgot to ask for", () => {
  const offers = [
    { id: "garden", note: "Clara in her rose garden" },
    { id: "boat", note: "The old fishing boat of Willem" },
    { id: "letter", note: "Clara's drawing of the harbour, only once she trusts me" },
  ];
  const got = (text: string, action = "", from = offers) => readPicture(text, from, action).shown?.id;
  it("is shown when the reply gives one that fits", () => {
    assert.equal(got('Your phone buzzes. Clara has sent a photo of herself in the garden.\n\n---\n**What will you do?**\n- a\n- b\n- c'), "garden");
    assert.equal(got("Willem slides a faded photograph over the table: his fishing boat."), "boat");
    assert.equal(got("Clara stuurt je een foto uit haar garden."), "garden");
  });
  it("is not shown when none comes, or when it is not clear", () => {
    for (const text of [
      "Clara walks in the garden.",
      "Clara has no photo of the garden.",
      'Clara shakes her head. "I won\'t send you a picture of my garden."',
      "A picture hangs on the wall.",
      "Clara shows you her drawing of the harbour.",
    ])
      assert.equal(got(text), undefined, text);
  });
  it("is the only one there is, when the player asks for a picture and gets one", () => {
    const one = [{ id: "x", note: "Her in Ostend" }];
    assert.equal(got("She smiles and sends you the photo.", "Send me a photo", one), "x");
    assert.equal(got("She smiles and sends you the photo.", "Hello", one), undefined);
  });
});

describe("notes and files", () => {
  it("says nothing without pictures, and numbers the notes", () => {
    assert.equal(boxNote([]), "");
    assert.match(boxNote(["Clara's\nhouse", "A letter"]), /\n1\. Clara's house\n2\. A letter\n/);
  });
  it("names the file, and keeps the picture with the campaign", () => {
    assert.equal(boxFile("The Fish & Fox", "My castle.PNG", "1f2e3d4c-9"), "the-fish-fox-my-castle-1f2e3d4c.jpg");
    assert.deepEqual(keptPictures(campaign([pic("a")])).map((p) => p.id), ["a"]);
  });
});

describe("the collection for all campaigns", () => {
  const p = (id: string, note: string, more = {}) => ({ id, note, file: `${id}.jpg`, ...more });
  it("starts with what the campaigns have, the newest note first in line", () => {
    const list = fromCampaigns([
      { updatedAt: 9, box: [p("a", "new"), p("b", "")] },
      { updatedAt: 1, box: [p("a", "old"), p("b", "harbour")] },
      { updatedAt: 5 },
    ]);
    assert.deepEqual(list, [p("a", "new"), p("b", "harbour")]);
  });
  it("follows a changed note, but not one that was emptied", () => {
    const list = withPicture([p("a", "one")], p("a", "two", { again: true }));
    assert.deepEqual(list, [p("a", "two", { again: true })]);
    assert.deepEqual(withPicture(list, p("a", " ")), [p("a", "two")]);
  });
  it("goes into the backup file and back", () => {
    const kept = keptFromFile(JSON.stringify({ rules: [], points: [], pictures: [p("a", "x"), { id: 3 }, p("b", "y")] }));
    assert.deepEqual(missingFrom({ rules: [], points: [], pictures: [p("a", "other")] }, kept).pictures, [p("b", "y")]);
  });
});
