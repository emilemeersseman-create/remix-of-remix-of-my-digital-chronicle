import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { atlasOf, visitedPlaces } from "./atlas.ts";
import { branch } from "./branches.ts";
import { describeCharacters, mergeCharacters, readCharacters, readUpdates, sceneCharacters, withTies } from "./characters.ts";
import { chapters, newestByMessage, paintingOf, placeAt, recordAt, withPainting } from "./paintings.ts";
import { readReply } from "./speakers.ts";
import { withCheckpoint } from "./undo.ts";
import { mostImportant, spread, webOf } from "./web.ts";
import { withWitnesses } from "./witnesses.ts";
import { emptyWorld, type Campaign, type Character, type ChatMessage, type Painting } from "./types.ts";

const card = (name: string, more: Partial<Character> = {}): Character => ({
  name, aliases: [], who: "", look: "", wants: "", standing: "", history: [], knows: [], lastSeen: "", ...more,
});
let n = 0;
const reply = (place: string, present?: string[], id = `r${n++}`): ChatMessage => ({
  id, role: "assistant", ts: 0, present,
  content: `A scene.\n\n---\n- **Location**: ${place}\n- **Time**: 9:40 PM\n- **Funds**: €5\n- **Stress**: Low`,
});
const campaign = (messages: ChatMessage[], characters: Character[] = []): Campaign => ({
  id: "c1", title: "The Fish & the Fox", createdAt: 0, updatedAt: 0, summary: "", summarizedThrough: -1, messages,
  world: { ...emptyWorld(), characters, currentDate: "4 May 1921", location: "Record place, Ghent" },
  setup: { persona: "p", era: "1921", setting: "s", tone: "t", pace: "grounded" },
});

describe("map", () => {
  const names = (c: Campaign) => visitedPlaces(c).spots.map((s) => `${s.town}: ${s.name} x${s.visits.length}`);

  it("groups places by town and recognises them again", () => {
    const c = campaign([
      reply("The Fish Market, Antwerp"), reply("Fish market – by the scales, Antwerp (raining)"),
      reply("Cathedral, Antwerp, Belgium"), reply("Kitchen, Villa Rosa, Antwerp"), reply("Kitchen"),
      reply("Old fish market"), reply("Antwerp"), reply("Station, Ghent"),
    ]);
    assert.deepEqual(names(c), [
      "antwerp: The Fish Market x3", "antwerp: Cathedral x1", "antwerp: Kitchen, Villa Rosa x2",
      "antwerp: Antwerp x1", "ghent: Station x1",
    ]);
    assert.equal(atlasOf(c).here, "ghent/station");
  });

  it("knows who was met where, by the name on the card", () => {
    const c = campaign(
      [reply("Inn, Ghent", ["Marta"]), reply("Dock, Ghent", ["Bo"]), reply("Inn, Ghent", ["Marta Vogel", "Bo"])],
      [card("Marta Vogel", { aliases: ["Marta"] }), card("Bo"), card("Old Jan", { lastSeen: "At the dock, spring 1920" })],
    );
    assert.deepEqual(visitedPlaces(c).spots.map((s) => s.people), [["Marta Vogel", "Bo"], ["Bo", "Old Jan"]]);
    assert.equal(atlasOf(c).roads.length, 1);
  });

  it("puts nothing on top of anything else, also with many places", () => {
    const c = campaign(Array.from({ length: 90 }, (_, i) => reply(`Place number${i}x, Town${i % 7}`)));
    const { spots, towns, width, height } = atlasOf(c);
    assert.equal(spots.length, 90);
    spots.forEach((a, i) => {
      assert.ok(a.x > 40 && a.y > 20 && a.x < width - 40 && a.y < height - 40);
      for (const b of spots.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) > 100 || Math.abs(a.y - b.y) > 60, `${a.name} ${b.name}`);
    });
    assert.equal(towns.length, 7);
  });

  it("copes with an empty story, and reads old records where replies name no place", () => {
    assert.equal(atlasOf(campaign([])).here, undefined);
    const bare = (id: string): ChatMessage => ({ id, role: "assistant", content: "Words.", ts: 0 });
    let c = campaign([bare("a"), bare("b"), bare("c")]);
    c = { ...c, summarizedThrough: 0, world: { ...c.world, location: "Bruges" } };
    c = { ...withCheckpoint(c), summarizedThrough: 1, world: { ...c.world, location: "Ghent" } };
    assert.deepEqual([0, 1, 2].map((i) => placeAt(c, i)), ["Bruges", "Ghent", "Ghent"]);
    assert.equal(recordAt(c, 0).location, "Bruges");
  });

  it("takes the Place line out of a reply, and gives it back to the storyteller", () => {
    const r = readReply('Rain.\n\n---\n**What will you do?**\n- a\n- b\n- c\n\n**Place:** Fish market, Antwerp.\nPresent: Bo');
    assert.equal(r.place, "Fish market, Antwerp");
    assert.deepEqual(r.present, ["Bo"]);
    assert.doesNotMatch(r.content, /Place|Present/);
    assert.equal(withWitnesses("Rain.", r), "Rain.\n\nPlace: Fish market, Antwerp\nPresent: Bo");
    assert.equal(withWitnesses("Rain.", {}), "Rain.");
    const story = "Place: a word on a sign.\n\nOne.\n\nTwo.\n\nThree.\n\nFour.";
    assert.deepEqual(readReply(story), { content: story });
  });
});

describe("album", () => {
  it("remembers where, when and which file", () => {
    const c = campaign([reply("Fish market, Antwerp", [], "m1")]);
    const p = paintingOf(c, "m1", { faces: ["Bo"], milder: 0 }, new Date(2026, 11, 30), "12345678-aaaa");
    assert.equal(p.file, "2026-12-30-the-fish-the-fox-fish-market-antwerp-12345678.jpg");
    assert.equal(p.when, "4 May 1921, 9:40 PM");
    assert.equal("milder" in p, false);
  });

  const at = (i: number, when: string, id = `p${i}`): Painting => ({ id, messageId: `m${i}`, at: i, ts: i, where: "", when, file: "" });

  it("makes a chapter per day, or per year in a long story", () => {
    const titles = (list: Painting[]) => chapters(list).map((c) => `${c.title}: ${c.paintings.length}`);
    assert.deepEqual(titles([at(3, "5 May 1921"), at(1, "4 May 1921, 9:40 PM"), at(2, "4 May 1921, late evening")]), ["4 May 1921: 2", "5 May 1921: 1"]);
    assert.deepEqual(titles([at(1, "Spring 1801"), at(2, "3 June 1801"), at(3, "1804")]), ["1801: 2", "1804: 1"]);
    assert.deepEqual(titles([at(1, "")]), ["Undated: 1"]);
    assert.equal(newestByMessage([at(1, "", "old"), at(1, "", "new")]).get("m1")?.id, "new");
  });

  it("gives a what-if path only the pictures from before it", () => {
    let c = campaign([reply("A", [], "m1"), reply("B", [], "m2")]);
    for (const id of ["m1", "m2"]) c = withPainting(c, paintingOf(c, id, {}));
    assert.deepEqual(branch(c, "m1", "x")!.paintings!.map((p) => p.messageId), ["m1"]);
  });
});

describe("relationship web", () => {
  const tie = (to: string, kind: string, what = "") => ({ to, kind, what });

  it("adds, changes and ends bonds, and skips what makes no sense", () => {
    let cards = mergeCharacters([card("Bo"), card("Ann")], readUpdates([{ name: "Bo", ties: [tie("Ann", "love"), tie("Ann", "family", "brother"), tie("the player", "hate"), tie("Ann", "nonsense"), 5] }]));
    const bo = () => cards.find((c) => c.name === "Bo")!.ties;
    assert.deepEqual(bo()!.map((t) => t.kind), ["love", "family"]);
    cards = mergeCharacters(cards, readUpdates([{ name: "Bo", ties: [tie("ann", "none")] }]));
    assert.deepEqual(bo()!.map((t) => t.kind), ["family"]);
    assert.deepEqual(readCharacters(JSON.parse(JSON.stringify(cards))), cards);
    const more = withTies(cards, readUpdates([{ name: "Ann", ties: [tie("Bo", "hate")] }, { name: "Nobody", ties: [tie("Bo", "hate")] }]));
    assert.deepEqual(more.map((c) => c.name), cards.map((c) => c.name));
    assert.equal(more.find((c) => c.name === "Ann")!.ties!.length, 1);
  });

  it("tells the bookkeeper about bonds, and never the storyteller", () => {
    const cards = [card("Bo", { ties: [{ to: "Ann", kind: "love", what: "since school" }] })];
    assert.match(describeCharacters(cards, [0], Infinity, undefined, true), /love Ann \(since school\)/);
    assert.doesNotMatch(sceneCharacters(cards, [], "I greet Bo"), /since school/);
  });

  it("reads family from the cards, once per pair, and what runs with the player", () => {
    const c = campaign([], [
      card("Marta Vogel", { family: "mother of Jan, your aunt" }),
      card("Jan Vogel", { family: "son of Marta Vogel; married to Lena" }),
      card("Lena", { ties: [{ to: "Marta", kind: "owes", what: "rent" }], standing: "in love with you" }),
    ]);
    c.world.matters = [{ id: "m1", what: "a loan of 20 francs", who: "Lena", due: "June" }];
    c.world.leverage = [{ id: "s1", kind: "favour", person: "Lena", what: "a lift", knownBy: [] }];
    const web = webOf(c);
    assert.deepEqual(web.bonds.filter((b) => b.kind === "family").map((b) => `${b.from}>${b.to}`), ["Marta Vogel>Jan Vogel", "Jan Vogel>Lena"]);
    assert.deepEqual(web.people[0].withYou, ["Family: your aunt"]);
    assert.deepEqual(web.people[2].withYou, ["Still open: a loan of 20 francs, due June", "Owes you a favour: a lift"]);
    assert.equal(web.people[2].mood, "love");
  });

  it("keeps faces apart, and shows the same picture every time", () => {
    const people = Array.from({ length: 60 }, (_, i) => card(`P${i}x`, { standing: ["hates you", "loves you", ""][i % 3], ties: i ? [{ to: `P${i >> 1}x`, kind: "friend", what: "" }] : [] }));
    const web = webOf(campaign([], people));
    const s = spread(web);
    const all = [s.you, ...s.at.values()];
    let overlaps = 0;
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) if (Math.abs(a.x - b.x) < 120 && Math.abs(a.y - b.y) < 110) overlaps++;
    });
    assert.equal(overlaps, 0);
    assert.deepEqual(spread(web), s);
    const few = mostImportant(web, 24);
    assert.equal(few.people.length, 24);
    assert.ok(few.bonds.every((b) => few.people.some((p) => p.card.name === b.from) && few.people.some((p) => p.card.name === b.to)));
  });
});
