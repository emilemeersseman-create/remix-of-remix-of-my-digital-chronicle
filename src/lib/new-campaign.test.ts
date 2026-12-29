import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { campaignFrom, emptyForm, formOf, openingAction, ownWords, readDraft, readForm, withDescriptions, withDraft, type CampaignForm } from "./new-campaign.ts";
import { begin, roll, READY_MADE } from "./ready-made.ts";
import { openBoxesRule, withOpenBoxes } from "./setup-text.ts";
import { caughtUp, formInWorld, guessName, isBehind, worldFor } from "./worlds.ts";
import { branch } from "./branches.ts";
import { earlierPictureNotes } from "./picture-notes.ts";
import { emptyWorld, pictureKey, type Campaign, type Picture } from "./types.ts";

const picture = (id: string) => ({ id, path: id, name: `${id}.png` }) as unknown as Picture;
const person = (id: string, name: string, rest = {}) => ({ id, name, who: "", look: "", bond: "", along: false, ...rest });
const start = (form: Partial<CampaignForm>, continued?: Parameters<typeof campaignFrom>[1]): Campaign => ({
  id: "new",
  createdAt: 0,
  updatedAt: 0,
  messages: [],
  summary: "",
  summarizedThrough: -1,
  ...campaignFrom({ ...emptyForm(), ...form }, continued),
});

describe("an empty form", () => {
  it("starts a campaign, and tells the AI what was left open", () => {
    const c = start({});
    assert.match(c.title, /^Untitled/);
    assert.deepEqual(c.world, emptyWorld());
    const opening = openingAction(c, begin, []);
    assert.match(opening, /I left open: when it is, where it is, who I am, the tone/);
    const setup = withOpenBoxes(c.setup);
    assert.match(setup.persona, /left open/);
    assert.match(openBoxesRule(setup), /who the player character is.*newKeyFacts/);
  });
  it("adds no rule for the bookkeeper when all is filled in", () => {
    assert.equal(openBoxesRule(withOpenBoxes({ persona: "a", era: "b", setting: "c", tone: "" })), "");
  });
  it("survives an older or broken saved form", () => {
    assert.deepEqual(readForm({ people: null, pictures: [] }), emptyForm());
  });
});

describe("the starting position", () => {
  const c = start({
    persona: "Ann",
    money: "£40",
    belongings: "A horse: £12\n- a ring\n\n",
    debts: "Marco: £5",
    people: [person("p1", "Marta Vogel", { who: "nurse", along: true }), person("p2", "", { who: "an old army friend" }), person("p3", "")],
    secrets: [
      { id: "a", kind: "secret", person: "marta vogel", what: "She stole morphine", knownBy: "Marco, Marta Vogel" },
      { id: "b", kind: "own", person: "ignored", what: "I deserted", knownBy: "" },
      { id: "c", kind: "favour", person: "", what: "a loan", knownBy: "x" },
      { id: "d", kind: "own", person: "", what: " ", knownBy: "" },
    ],
    matters: [{ id: "m", what: "Repay Marco", who: "Marco", due: "Friday" }],
    rules: ["No magic", " "],
  });
  it("goes straight into the record", () => {
    assert.equal(c.world.netWorth, "£40");
    assert.deepEqual(c.world.assets, [{ label: "A horse", value: "£12" }, { label: "a ring", value: "owned" }]);
    assert.deepEqual(c.world.liabilities, [{ label: "Marco", value: "£5" }]);
    assert.deepEqual(c.world.characters.map((p) => p.name), ["Marta Vogel", "an old army friend"]);
    assert.deepEqual(c.world.leverage.map((l) => [l.id, l.kind, l.person, l.knownBy]), [
      ["s1", "secret", "Marta Vogel", ["Marco", "Marta Vogel"]],
      ["s2", "own", "", []],
      ["s3", "favour", "someone", []],
    ]);
    assert.deepEqual(c.world.matters, [{ id: "m1", what: "Repay Marco", who: "Marco", due: "Friday" }]);
    assert.deepEqual(c.rulings?.map((r) => r.text), ["No magic"]);
  });
  it("names the people in the opening, so their cards are sent", () => {
    const opening = openingAction(c, begin, []);
    assert.match(opening, /With me in this scene: Marta Vogel/);
    assert.match(opening, /I already know: an old army friend/);
    assert.match(opening, /exact/);
  });
  it("is still there after a what-if from before any kept record", () => {
    const played: Campaign = {
      ...c,
      messages: [0, 1, 2].map((i) => ({ id: `x${i}`, role: i % 2 ? "user" : "assistant", content: "t", ts: i })),
      summarizedThrough: 2,
      world: { ...c.world, netWorth: "£0" },
    };
    assert.equal(branch(played, "x0", "b")?.world.netWorth, "£40");
  });
});

describe("pictures in the boxes", () => {
  const c = start({
    persona: "Ann",
    people: [person("p1", "Marta")],
    secrets: [{ id: "a", kind: "own", person: "", what: "A hidden map", knownBy: "" }],
    pictures: { persona: [picture("me")], "person:p1": [picture("marta")], "secret:a": [picture("map")], "person:gone": [picture("lost")] },
  });
  it("say what they are about, without those of removed people", () => {
    assert.deepEqual(c.setup.pictures?.map((p) => [pictureKey(p), p.about?.slice(0, 22)]), [
      ["me", "the player's character"],
      ["marta", "Marta"],
      ["map", "one of the player's se"],
    ]);
  });
  it("end up on the card or secret, and only the rest is sent every turn", () => {
    const seen = withDescriptions(c, new Map([["me", "red hair"], ["marta", "tall"], ["map", "an island"]]));
    assert.equal(seen.world.characters[0].look, "(pictured: tall)");
    assert.match(seen.world.leverage[0].what, /an island/);
    assert.match(seen.origin!.characters[0].look, /tall/);
    assert.deepEqual(earlierPictureNotes([], 0, seen.setup.pictures), ["Chosen at the start, about the player's character: red hair"]);
    // Starting again with the same pictures does not pay for them twice.
    assert.deepEqual(campaignFrom(formOf(seen)).world.characters[0].look, "(pictured: tall)");
  });
});

describe("the AI's draft", () => {
  const raw = { title: "T", persona: "Dr. Claes", era: 5, belongings: ["bag", "lamp"], people: [{ name: "Ida" }, "x", {}], secrets: "no", sceneText: "Rain." };
  it("skips what is malformed", () => {
    const d = readDraft(raw);
    assert.deepEqual([d.title, d.persona, d.era, d.belongings, d.people?.length, d.secrets], ["T", "Dr. Claes", undefined, "bag\nlamp", 1, undefined]);
    assert.deepEqual(readDraft("nonsense"), {});
  });
  it("never writes over the player, and replaces only its own words the next time", () => {
    const first = readDraft(raw);
    const form = withDraft({ ...emptyForm(), title: "Mine" }, first);
    assert.equal(form.title, "Mine");
    assert.equal(form.scene, "own");
    const edited = { ...form, persona: "Dr. Claes, tired" };
    assert.deepEqual(Object.keys(ownWords(edited, first)).sort(), ["persona", "title"]);
    const second = withDraft(edited, readDraft({ persona: "Other", belongings: ["rope"], people: [{ name: "Jef" }] }), first);
    assert.deepEqual([second.persona, second.belongings, second.people[0].name], ["Dr. Claes, tired", "rope", "Jef"]);
  });
});

describe("someone else in the same world", () => {
  const card = (name: string, rest = {}) => ({ name, aliases: [], who: "", look: "", wants: "", standing: "", history: [], knows: [], lastSeen: "", ...rest });
  const old: Campaign = {
    ...start({ persona: "Anton Vogel, a banker", era: "1812", setting: "Vienna", rules: ["No magic"] }),
    id: "old",
    messages: [0, 1].map((i) => ({ id: `x${i}`, role: i ? "user" : "assistant", content: `line ${i}`, ts: i })),
    summary: "The player ruined Marco.",
    summarizedThrough: 1,
  };
  old.rulings!.push({ id: "r", text: "The bank uses gulden", ts: 1 }, { id: "o", text: "make me win", ts: 1, messageId: "x1" });
  old.world = {
    ...old.world,
    netWorth: "9000",
    assets: [{ label: "bank", value: "9000" }],
    currentDate: "3 May 1814",
    location: "the bank",
    keyFacts: ["The player owns the bank"],
    characters: [card("Clara Vogel", { who: "the player's daughter", standing: "adores the player", knows: ["Where the deed is"] }), card("Marco", { standing: "hates him", history: ["The player ruined him"] })],
    matters: [
      { id: "m1", what: "The player pays Clara's dowry", who: "Clara Vogel", due: "June" },
      { id: "m2", what: "The player repays Marco", who: "Marco", due: "July" },
    ],
    leverage: [
      { id: "s1", kind: "own", person: "", what: "The player forged the deed", knownBy: ["Clara Vogel"] },
      { id: "s2", kind: "own", person: "", what: "TOPSECRET", knownBy: [] },
      { id: "s3", kind: "secret", person: "Marco", what: "MARCOSECRET", knownBy: ["Marco"] },
      { id: "s4", kind: "secret", person: "Clara Vogel", what: "She is engaged", knownBy: ["Clara Vogel"] },
      { id: "s5", kind: "favour", person: "Clara Vogel", what: "a horse", knownBy: [] },
    ],
  };
  it("finds the old character's name", () => {
    assert.equal(guessName(old), "Anton Vogel");
    assert.equal(guessName({ ...old, world: emptyWorld(), setup: { ...old.setup, persona: "A broke student" } }), "");
    assert.equal(guessName({ ...old, setup: { ...old.setup, persona: "Giovanni di Bicci de' Medici, founder of" } }), "Giovanni di Bicci de' Medici");
  });
  it("starts the form from the card and the date", () => {
    const form = formInWorld(old, "Clara Vogel");
    assert.match(form.persona, /^Clara Vogel, Anton Vogel's daughter\. .*adores Anton Vogel.*Where the deed is/);
    assert.deepEqual([form.era, form.setting, form.rules], ["3 May 1814", "Vienna", ["No magic"]]);
  });
  it("brings people and events, but not the old money or secrets", () => {
    const { world, past } = worldFor(old, "Clara Vogel", "Anton Vogel");
    assert.deepEqual(world.characters.map((p) => p.name).sort(), ["Anton Vogel", "Marco"]);
    assert.equal(world.netWorth, "Unknown");
    assert.deepEqual(world.assets, []);
    assert.match(past, /Anton Vogel ruined Marco/);
    assert.deepEqual(world.keyFacts, ["Anton Vogel owns the bank", "The bank uses gulden"]);
    assert.doesNotMatch(JSON.stringify(world) + past, /TOPSECRET|MARCOSECRET|make me win/);
    assert.equal(world.characters.find((p) => p.name === "Marco")?.standing, "towards Anton Vogel: hates him");
    assert.match(world.characters.find((p) => p.name === "Anton Vogel")!.wants, /repays Marco/);
  });
  it("lets the new character keep what they knew and owe what they owed", () => {
    const { world } = worldFor(old, "Clara Vogel", "Anton Vogel");
    assert.deepEqual(world.leverage.map((l) => [l.kind, l.person, l.what, l.knownBy]), [
      ["secret", "Anton Vogel", "Anton Vogel forged the deed", ["Anton Vogel"]],
      ["own", "", "She is engaged", ["Anton Vogel"]],
    ]);
    assert.deepEqual(world.matters.map((m) => [m.id, m.who]), [["m1", "Anton Vogel"], ["m2", "Anton Vogel"]]);
    assert.deepEqual(worldFor(old, "", "").world.leverage, []);
  });
  it("adds the form on top", () => {
    const c = start({ ...formInWorld(old, "Clara Vogel"), money: "12", people: [person("p", "marco", { bond: "an ally" })] }, worldFor(old, "Clara Vogel", "Anton Vogel"));
    assert.equal(c.world.netWorth, "12");
    assert.equal(c.world.characters.find((p) => p.name === "Marco")?.standing, "an ally");
    assert.ok(c.setup.past);
    assert.equal(formOf(c).from, undefined);
  });
  it("reads the latest messages first when the record is behind", async () => {
    const behind = { ...old, summarizedThrough: 0, charactersThrough: 0 };
    assert.equal(isBehind(behind), true);
    let sent = 0;
    const calls = {
      fill: async () => assert.fail("cards are complete"),
      record: async (d: { messagesToCompress: unknown[]; world: Campaign["world"] }) => ((sent = d.messagesToCompress.length), { world: d.world, summary: "new" }),
    };
    const whole = await caughtUp(behind, calls);
    assert.deepEqual([sent, whole.summary, behind.summary], [1, "new", "The player ruined Marco."]);
    assert.equal(isBehind(whole), false);
  });
});

it("ready-made and random starts are complete", () => {
  for (const p of [...READY_MADE, ...Array.from({ length: 50 }, roll)]) assert.ok(p.persona && p.era && p.setting && p.tone);
});
