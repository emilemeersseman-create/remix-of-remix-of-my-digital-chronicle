import { markedDelivery, toldDelivery } from "./delivery";
import { splitPlace, splitPresent } from "./witnesses";
import type { ChatMessage, Delivery, Speaker } from "./types";

/** How the storyteller marks who says what, so that every character can have a voice of their own. */
export const SPEAKER_FORMAT = `WHO IS SPEAKING: right before the opening quotation mark of everything said aloud in the scene, put a mark with the speaker's name and w for a woman or m for a man, like this:
[[Name|w]]"They counted twice," she says. [[Name|w]]"Twice."
Use the name as on their card, or a short description for someone without a name, such as [[Innkeeper|m]]. Repeat the mark for every separate quote. When a line is not said in a normal voice, add one word for how it sounds: whisper, soft, shout, scream, happy, sad, angry, afraid or seductive (adults only), in English in every language: [[Name|w|whisper]]"Come in." Loudness goes before mood. Use it only where it can clearly be heard in their voice, and then for every quote said so; most lines have none. No mark for the player character, for thoughts, for quoted writing, or in the suggestions. The app takes the marks out and the player never sees them, so the text must also be clear without them.`;

const OPEN = `["“”„«‘']`;
const MARK = new RegExp(
  // Two brackets, or one when a quote follows at once.
  `\\[\\[([^\\[\\]\\n]{1,80})\\]\\][ \\t]?|\\[([^\\[\\]\\n]{1,80})\\](?=[ \\t]?[*_]*${OPEN})[ \\t]?`,
  "g",
);
const PLAYER = /^(you|(the )?player( character)?|jij|speler)$/i;

/** Take the marks out of a reply, and remember where each speaker starts. */
export function splitSpeakers(text: string): { content: string; speakers?: Speaker[] } {
  const speakers: Speaker[] = [];
  let content = "";
  let from = 0;
  for (const m of text.matchAll(MARK)) {
    content += text.slice(from, m.index);
    from = m.index + m[0].length;
    const [name, ...rest] = (m[1] ?? m[2]).split("|").map((s) => s.replace(/[*_`]/g, "").trim());
    const say = rest.map(markedDelivery).find(Boolean);
    const sex = rest.find((r) => !markedDelivery(r));
    if (!name || PLAYER.test(name)) continue;
    const speaker: Speaker = { at: content.length, name };
    if (/^(w|f|v)/i.test(sex ?? "")) speaker.voice = "woman";
    else if (/^m/i.test(sex ?? "")) speaker.voice = "man";
    if (say) speaker.say = say;
    speakers.push(speaker);
  }
  content += text.slice(from);
  return speakers.length > 0 ? { content, speakers } : { content };
}

/** Everything the app keeps from a reply of the storyteller. */
export function readReply(narration: string): Pick<ChatMessage, "content" | "present" | "place" | "speakers"> {
  const { content, present } = splitPresent(narration);
  const { content: story, place } = splitPlace(content);
  return { ...splitSpeakers(story), ...(place && { place }), ...(present && { present }) };
}

/** A reply as the storyteller wrote it, so it keeps marking who speaks. */
export function withSpeakers(text: string, { speakers = [] }: Pick<ChatMessage, "speakers">): string {
  let marked = "";
  let from = 0;
  for (const { at, name, voice, say } of speakers) {
    if (at >= text.length) break;
    marked += `${text.slice(from, at)}[[${name}${voice ? `|${voice[0]}` : ""}${say ? `|${say}` : ""}]]`;
    from = at;
  }
  return marked + text.slice(from);
}

const CLOSE: Record<string, string> = {
  '"': '"”',
  "“": '”"',
  "”": '”"',
  "„": '”“"',
  "«": "»",
  "‘": "’",
  "'": "'",
};

/** Where the quote that starts at `at` ends, or -1 when there is no quote. */
function quoteEnd(text: string, at: number): number {
  const start = /^[*_ \t]*/.exec(text.slice(at, at + 6))![0].length + at;
  const close = CLOSE[text[start]];
  if (!close) return -1;
  const stop = text.indexOf("\n\n", start);
  const limit = stop === -1 ? text.length : stop;
  for (let i = start + 1; i < limit; i++) {
    if (!close.includes(text[i])) continue;
    // An apostrophe inside a word is not the end of a quote.
    if (/['’]/.test(text[i]) && /[\p{L}\p{N}]/u.test(text[i + 1] ?? "")) continue;
    return i + 1;
  }
  return limit;
}

/** How each speaker says their line: as marked, or else as the words around the quote tell. */
export function deliveriesOf(content: string, speakers: Speaker[] = []): (Delivery | undefined)[] {
  return speakers.map(({ at, say }) => {
    if (say) return say;
    const end = quoteEnd(content, at);
    return end === -1 ? undefined : toldDelivery(content, at, end);
  });
}

// Characters that no story contains. They mark the quotes while the text is made ready for reading.
const START = "\uE000";
const MIDDLE = "\uE001";
const END = "\uE002";

/** Put invisible signs around the quotes, which survive what `voiced` does to the text. */
export function signQuotes(content: string, speakers: Speaker[] = []): string {
  let signed = "";
  let from = 0;
  speakers.forEach(({ at }, i) => {
    const end = at < from ? -1 : quoteEnd(content, at);
    if (end === -1) return;
    signed += `${content.slice(from, at)}${START}${i}${MIDDLE}${content.slice(at, end)}${END}`;
    from = end;
  });
  return signed + content.slice(from);
}

/** The text in pieces, each with the number of its speaker, or null for the narrator. */
export function readPieces(signed: string): { text: string; speaker: number | null }[] {
  return signed
    .split(START)
    .flatMap((part, i) => {
      if (i === 0) return [{ text: part, speaker: null }];
      const [who, rest = ""] = part.split(MIDDLE);
      const [quote, after = ""] = rest.split(END);
      return [
        { text: quote, speaker: Number(who) },
        { text: after, speaker: null },
      ];
    })
    .filter((p) => /[\p{L}\p{N}]/u.test(p.text));
}
