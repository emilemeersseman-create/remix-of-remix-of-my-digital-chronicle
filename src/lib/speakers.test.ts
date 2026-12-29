import { describe, expect, test } from "bun:test";
import { readPieces, readReply, signQuotes, splitSpeakers, withSpeakers } from "./speakers";
import { spokenText } from "./speech";

const told = '**Clara** turns. [[Clara Wouters|w]]"They counted twice," she says. [[Clara Wouters|w]] "It\'s bad."\n\n[[Joost|m]]“Run!” he shouts.';
const heard = (text: string) => {
  const { content, speakers } = splitSpeakers(text);
  return readPieces(spokenText(signQuotes(content, speakers))).map((p) => [
    p.speaker === null ? null : speakers![p.speaker].name,
    p.text.trim(),
  ]);
};

describe("who says what", () => {
  test("the marks never reach the player", () => {
    const { content, speakers } = splitSpeakers(told);
    expect(content).toBe(
      '**Clara** turns. "They counted twice," she says. "It\'s bad."\n\n“Run!” he shouts.',
    );
    expect(speakers!.map((s) => [s.name, s.voice])).toEqual([
      ["Clara Wouters", "woman"],
      ["Clara Wouters", "woman"],
      ["Joost", "man"],
    ]);
  });
  test("each quote goes to its speaker, the rest to the narrator", () => {
    expect(heard(told)).toEqual([
      [null, "Clara turns."],
      ["Clara Wouters", '"They counted twice,"'],
      [null, "she says."],
      ["Clara Wouters", '"It\'s bad."'],
      ["Joost", "“Run!”"],
      [null, "he shouts."],
    ]);
  });
  test("single and Dutch quotes, italics, and a quote that is never closed", () => {
    expect(heard("[[A|w]]'Don't go,' she says.")[0]).toEqual(["A", "'Don't go,'"]);
    expect(heard("[[A|v]]„Kom binnen”, zegt ze.")[0]).toEqual(["A", "„Kom binnen”"]);
    expect(heard('[[A|m]]*"Hush."* He nods.')[0][0]).toBe("A");
    expect(heard('[[A|m]]"No end here\n\nNext part.')).toEqual([
      ["A", '"No end here'],
      [null, "Next part."],
    ]);
  });
  test("single brackets count only before a quote; the player and markless text stay with the narrator", () => {
    expect(splitSpeakers('[Joost] "Hi." See [this](x) and [x].').content).toBe(
      '"Hi." See [this](x) and [x].',
    );
    expect(splitSpeakers('[[You]]"Hi."')).toEqual({ content: '"Hi."' });
    expect(heard('"Hi," she says.')).toEqual([[null, '"Hi," she says.']]);
    expect(heard("[[A|w]]No quote.")).toEqual([[null, "No quote."]]);
  });
  test("the storyteller sees its marks again, also when the end of the reply is cut off", () => {
    const reply = readReply(told + "\n\nPresent: Clara Wouters");
    expect(reply.present).toEqual(["Clara Wouters"]);
    const back = withSpeakers(reply.content, reply);
    expect(splitSpeakers(back)).toEqual({ content: reply.content, speakers: reply.speakers });
    expect(withSpeakers(reply.content.slice(0, 20), reply)).toContain("[[Clara Wouters|w]]");
  });
});
