import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MOST_NOTES, boxFile, boxNote, shownIn, splitPicture, waitingPictures, withoutShown } from "./picture-box.ts";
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
    assert.equal(shownIn(c.messages[0], c.box), undefined);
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
  it("leaves the story alone", () => {
    for (const text of ["Picture: 1\n\nYou look at it." + "\nMore.".repeat(9), "A.\nPicture: a man with a hat.\nPresent: nobody", "Plain."])
      assert.deepEqual(splitPicture(text, box), { content: text });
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
