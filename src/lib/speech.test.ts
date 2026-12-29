import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  femaleVoices,
  languageOf,
  selectFemaleVoice,
  speechChunks,
  spokenText,
  stripLedger,
  voiceLabel,
} from "./speech.ts";

const david = { name: "Microsoft David - English (United States)", lang: "en-US" };
const zira = { name: "Microsoft Zira - English (United States)", lang: "en-US" };
const guy = { name: "Microsoft Guy Online (Natural) - English (United States)", lang: "en-US" };
const aria = { name: "Microsoft Aria Online (Natural) - English (United States)", lang: "en-US" };
const ava = {
  name: "Microsoft AvaMultilingual Online (Natural) - English (United States)",
  lang: "en-US",
};

describe("female narration", () => {
  it("prefers natural voices over the older device voice listed first", () => {
    assert.equal(selectFemaleVoice([david, zira, guy, aria, ava]), ava);
  });
  it("keeps the chosen voice, and falls back when it is gone", () => {
    assert.equal(selectFemaleVoice([zira, aria, ava], aria.name), aria);
    assert.equal(selectFemaleVoice([zira, ava], aria.name), ava);
  });
  it("falls back to a device voice, never to a male one", () => {
    assert.equal(selectFemaleVoice([david, zira]), zira);
    assert.equal(selectFemaleVoice([david, guy]), undefined);
  });
  it("does not mistake Google's male voice for a female one", () => {
    const male = { name: "Google UK English Male", lang: "en-GB" };
    const female = { name: "Google UK English Female", lang: "en-GB" };
    assert.deepEqual(femaleVoices([male, female]), [female]);
  });
  it("skips voices with missing details", () => {
    const broken = { name: "Microsoft undefined Online (Natural) - undefined", lang: undefined };
    assert.deepEqual(femaleVoices([broken as never, zira]), [zira]);
  });
  it("labels voices by first name and region", () => {
    assert.equal(voiceLabel(aria), "Aria (United States)");
  });
});

describe("Dutch narration", () => {
  const online = (name: string, region: string, lang: string) => ({
    name: `Microsoft ${name} Online (Natural) - Dutch (${region})`,
    lang,
  });
  const dena = online("Dena", "Belgium", "nl-BE");
  const arnaud = online("Arnaud", "Belgium", "nl-BE");
  const colette = online("Colette", "Netherlands", "nl-NL");
  const fenna = online("Fenna", "Netherlands", "nl-NL");
  const maarten = online("Maarten", "Netherlands", "nl-NL");
  const all = [arnaud, maarten, fenna, colette, ava, dena];

  it("offers the Dutch female voices first, then the multilingual ones", () => {
    assert.deepEqual(femaleVoices([aria, zira, ...all], "nl"), [dena, colette, fenna, ava]);
    assert.deepEqual(femaleVoices(all), [ava]);
    assert.equal(selectFemaleVoice([arnaud, maarten, aria], null, "nl"), undefined);
    assert.equal(selectFemaleVoice(all, ava.name, "nl"), ava);
    assert.equal(selectFemaleVoice(all, null, "nl"), dena);
    assert.equal(selectFemaleVoice(all, fenna.name, "nl"), fenna);
    assert.equal(voiceLabel(dena), "Dena (Belgium)");
  });
  it("hears which language a text is in", () => {
    assert.equal(languageOf("Het regent op de Korenmarkt. 'Je bent laat,' zegt een vrouw."), "nl");
    assert.equal(languageOf("Jan de Vries van der Berg pours the wine and looks at you."), "en");
    assert.equal(languageOf("Hm."), "en");
  });
});

describe("spoken text", () => {
  it("reads content rather than markdown punctuation", () => {
    assert.equal(spokenText("**Mira**: [Hello](https://example.org)"), "Mira: Hello");
    assert.equal(spokenText("- **Rest**\n> Salt & <smoke>"), "Rest\nSalt and smoke");
  });
  it("leaves out the ledger but keeps the story and the suggestions", () => {
    const ledger = "**Ledger**\n- **Income (this period):** 5 florins\n- **Net worth:** 17 florins";
    const ask = "**What will you do?**\n- Rest";
    const expected = `The door opens.\n\n${ask}`;
    assert.equal(stripLedger(`The door opens.\n\n---\n\n${ledger}\n\n---\n\n${ask}`), expected);
    assert.equal(stripLedger(`The door opens.\n\n---\n### Ledger\n- 5\n\n${ask}`), expected);
    assert.equal(stripLedger("The ledger lies open."), "The ledger lies open.");
  });
  it("splits long text on sentences without losing words", () => {
    const text = `${"The rain fell on Ghent. ".repeat(40).trim()}\n\n"Who are you?" she asked.`;
    const chunks = speechChunks(text);
    assert.ok(chunks.every((c) => c.length <= 280 && /[.!?]["”]?$/.test(c)));
    assert.equal(chunks.join(" "), text.replace(/\s+/g, " "));
    assert.equal(chunks.at(-1), '"Who are you?" she asked.');
  });
  it("keeps text that has no closing punctuation", () => {
    assert.deepEqual(speechChunks("Go north\nPay $3.50 now"), ["Go north", "Pay $3.50 now"]);
  });
});
