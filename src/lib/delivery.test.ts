import { describe, expect, test } from "bun:test";
import { deliveriesOf, signQuotes, splitSpeakers, withSpeakers } from "./speakers";

/** How each quote is said, with a mark before each of them that names only the speaker. */
const told = (text: string) => {
  const { content, speakers } = splitSpeakers(text.replace(/(?<=^|\s)["„]/g, (q) => `[[A|w]]${q}`));
  return deliveriesOf(content, speakers);
};

describe("how a line is said", () => {
  test("the storyteller's mark tells, and it gets its own marks back", () => {
    const text =
      '[[Clara|w|whisper]]"Come in." [[Joost|m|SHOUTING]]"No!" [[Clara|scream]]"Oh!" [[Joost|m]]"Fine."';
    const { content, speakers } = splitSpeakers(text);
    expect(content).toBe('"Come in." "No!" "Oh!" "Fine."');
    expect(speakers!.map((s) => [s.voice, s.say])).toEqual([
      ["woman", "whisper"],
      ["man", "shout"],
      [undefined, "scream"],
      ["man", undefined],
    ]);
    expect(splitSpeakers(withSpeakers(content, { speakers }))).toEqual({ content, speakers });
  });
  test("Emile's example, from the words alone", () => {
    expect(
      told(
        'The woman is shocked and screams "Oh!", she then shouts angrily "Stop it! I don\'t want you here", she then whispers "alright, come in."',
      ),
    ).toEqual(["scream", "shout", "whisper"]);
  });
  test("words after the quote, and between two halves", () => {
    expect(told('"Go," she whispers, "please."')).toEqual(["whisper", "whisper"]);
    expect(told('"Go," he says. "Now." He shouts at the dog.')).toEqual([undefined, undefined]);
    expect(told('He shouts at her, and she says "no".')).toEqual([undefined]);
    expect(told('"Go," she says softly.')).toEqual(["soft"]);
    expect(told('She does not shout. "Go." He stops whispering and says "Go."')).toEqual([
      undefined,
      undefined,
    ]);
  });
  test("moods, and loudness goes before mood", () => {
    expect(
      told(
        'She sobs: "He is gone." "Lovely!" she says happily. "Get out," he snaps. He shouts angrily "Out!"',
      ),
    ).toEqual(["sad", "happy", "angry", "shout"]);
    expect(
      told("„Wie is daar?” vraagt ze bang. „Kom maar,” zegt hij verleidelijk. „Leuk!” lacht ze."),
    ).toEqual(["afraid", "seductive", "happy"]);
  });
  test("Dutch", () => {
    expect(
      told(
        "Ze fluistert: „Kom binnen.” „Weg!”, schreeuwt hij. „Nee!” gilt ze. „Goed,” zegt ze zachtjes.",
      ),
    ).toEqual(["whisper", "shout", "scream", "soft"]);
    expect(told("„Goed,” zegt ze. Zijn gilet is rood.")).toEqual([undefined]);
  });
  test("a mark without a quote does not break anything", () => {
    const { content, speakers } = splitSpeakers("[[A|w|whisper]]No quote.");
    expect(deliveriesOf(content, speakers)).toEqual(["whisper"]);
    expect(signQuotes(content, speakers)).toBe("No quote.");
  });
});
