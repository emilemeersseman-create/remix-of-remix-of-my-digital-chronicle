import { withOocReminder } from "./ooc";
import { scenePaceNote, type ScenePace } from "./scene-pace";
import { splitStatus, type StatusLine } from "./status";
import { splitPlace, splitPresent, withWitnesses } from "./witnesses";

// What a small model on the player's computer gets for a turn. The usual prompt
// is far too long for one: it loses the scene and the format. So this says the
// same in fewer words, and puts the player's action last, because a small model
// follows what it read last. The ledger and the suggestions are a second, short
// question, answered as a form. Asked for both at once, it mixes them up.

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

interface LocalTurn {
  setup: { persona: string; era: string; setting: string; tone: string };
  /** Date, place and money, a line each. */
  now: string;
  facts: string[];
  summary: string;
  cards: string;
  matters: string;
  rulings: string[];
  corrections: string[];
  chat: Message[];
  action: string;
  pace: ScenePace;
  /** The labels of the ledger, or none when this game leaves it to the record. */
  ledgerLabels: string[];
  /** The ledger as it stands, when no message in the chat has one. */
  ledger?: string;
}

const CHAT_ROOM = 8_000;

/** The start of a text, cut at a word. */
const head = (text: string, room: number) =>
  text.length <= room ? text : `${text.slice(0, room).replace(/\s+\S*$/, "")} …`;
/** The end of a text, which is the newest part of a summary. */
const tail = (text: string, room: number) =>
  text.length <= room ? text : `… ${text.slice(-room).replace(/^\S*\s+/, "")}`;
const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

/** A message without its ledger, and the ledger apart. */
function apart(m: Message): { message: Message; story: string; status: StatusLine[] } {
  if (m.role !== "assistant") return { message: m, story: m.content, status: [] };
  const { content, present } = splitPresent(m.content);
  const { content: rest, place } = splitPlace(content);
  const { story, status } = splitStatus(rest);
  return { message: { ...m, content: withWitnesses(story, { present, place }) }, story, status };
}

/** The newest messages that fit, and always the last one. */
function newest(chat: Message[]): Message[] {
  let from = chat.length;
  for (let room = CHAT_ROOM; from > 0; from--) {
    room -= chat[from - 1].content.length;
    if (room < 0 && from < chat.length) break;
  }
  return chat.slice(from);
}

/** A turn in two questions: the story, and after it the form. */
export interface LocalPrompt {
  messages: Message[];
  /** The player's own message. */
  action: string;
  /** Asked after the story, in the same chat, so little has to be read again. */
  form: string;
  /** The ledger before this scene. Empty when the reply gets none. */
  ledger: StatusLine[];
}

/** What the form gives back, all as text except the lists. */
export interface LocalForm {
  [label: string]: unknown;
  place?: string;
  present?: string[];
  suggestions?: string[];
}

export function localPrompt(t: LocalTurn): LocalPrompt {
  const parts = t.chat.map(apart);
  const last = parts.filter((p) => p.message.role === "assistant").at(-1);
  const status =
    parts.filter((p) => p.status.length > 0).at(-1)?.status ??
    (t.ledger ? splitStatus(`Ledger\n${t.ledger}`).status : []);
  const talk = t.pace === "talk";
  const ledger = (talk ? [] : t.ledgerLabels).map((label) => ({
    label,
    value:
      status
        .find((s) => s.label.toLowerCase() === label.toLowerCase())
        ?.value.replace(/\n/g, ", ") ?? "",
  }));

  const system = `You are the storyteller of a roleplay for one player. The player is "you" in the story.

RULES:
- Go on from the exact moment where the last scene stopped. Never go back to an earlier scene, and never repeat it.
- First carry out what the player's newest message says. When it moves time on, such as "Continue to Wednesday morning", the night or the days are over: begin at that new moment, with the place and the people who fit it.
- NEVER speak, think, decide or act for the player beyond what their message says. Write no spoken line for them, not even a greeting or a thank you. When someone talks to the player, stop there and let the player answer.
- The player is always "you", never "I".
- Write only the story. No ledger, no list of choices, no headings.
- ${talk ? "Give only the other person's answer, in one to three short lines." : "Write two to four short paragraphs. Somebody who is there speaks aloud, with a will of their own."} Stop at a moment where the player has to react.
- People know only what they saw or heard themselves.
- Write in the language of the latest scenes.
- Right before every spoken line, put a mark with the speaker's name and w for a woman or m for a man: [[Name|w]]"Good morning."

THE PLAYER'S CHARACTER: ${head(t.setup.persona, 1500)}
TIME: ${head(t.setup.era, 300)}
WORLD: ${head(t.setup.setting, 1000)}
TONE: ${head(t.setup.tone, 400)}

FACTS:
${tail(list(t.facts) || "(none)", 1500)}

THE STORY SO FAR:
${tail(t.summary, 3500) || "(this is the very first scene)"}`;

  const form = `Leave the story now. Fill in the form about the scene you just wrote, as JSON.
${
  ledger.length > 0
    ? `
The ledger before this scene:
${list(ledger.map((l) => `${l.label}: ${l.value || "not known yet"}`))}
Copy each value, and change only what this scene changed. Money changes only when someone paid or was paid in this scene.
`
    : ""
}
- "place": where the scene ends, as "building or spot, town".
- "present": the names of the others who are in this scene, without the player.
- "suggestions": three different things the player could do or say next, at most 20 words each. Write each as the player's own message, in the first person and in the language of the story. At least one is a spoken line in quotation marks.`;

  const action = `NOTES FOR YOU, NOT PART OF THE STORY
${ledger.some((l) => l.value) ? list(ledger.map((l) => `${l.label}: ${l.value}`)) : t.now}

PEOPLE:
${head(t.cards, 3000)}

${head(t.matters, 1200)}

THE PLAYER'S STANDING ORDERS:
${tail(list([...t.rulings, ...t.corrections]) || "(none)", 1500)}
${t.pace === "normal" ? "" : `\n${scenePaceNote(t.pace)}\n`}
${last ? `THE LAST SCENE STOPPED HERE:\n${tail(last.story.trim(), 700)}\n\n` : ""}THE PLAYER'S NEWEST MESSAGE:
${withOocReminder(t.action)}

Now write what happens next because of that message. Do not speak for the player: stop as soon as it is their turn to say or decide something.`;

  return {
    messages: [
      { role: "system", content: system },
      ...newest(parts.map((p) => p.message)),
      { role: "user", content: action },
    ],
    action: t.action,
    form,
    ledger,
  };
}

/** The shape of the form, which the program makes the model keep to. */
export function formSchema(ledger: StatusLine[]) {
  const text = { type: "string" };
  const properties = {
    ...Object.fromEntries(ledger.map((l) => [l.label, text])),
    place: text,
    present: { type: "array", items: text, maxItems: 8 },
    suggestions: { type: "array", items: text, minItems: 3, maxItems: 3 },
  };
  return { type: "object", properties, required: Object.keys(properties) };
}

const line = (value: unknown) =>
  typeof value === "string" || typeof value === "number"
    ? String(value)
        .replace(/\s*\n\s*/g, ", ")
        .trim()
    : "";
const lines = (value: unknown) => (Array.isArray(value) ? value.map(line).filter(Boolean) : []);

/** The story and the form as one reply, in the format the rest of the app reads. */
export function joinReply(story: string, before: StatusLine[], form: LocalForm | null): string {
  const ledger = before
    .map((l) => ({ ...l, value: line(form?.[l.label]) || l.value }))
    .filter((l) => l.value);
  const suggestions = lines(form?.suggestions);
  const place = line(form?.place);
  return [
    story.trim(),
    ledger.length > 0 && `---\n${ledger.map((l) => `- **${l.label}**: ${l.value}`).join("\n")}`,
    suggestions.length > 0 && `---\n**What will you do?**\n${list(suggestions)}`,
    [
      ledger.length === 0 && place && `Place: ${place}`,
      form &&
        Array.isArray(form.present) &&
        `Present: ${lines(form.present).join(", ") || "nobody"}`,
    ]
      .filter(Boolean)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

const SAYS =
  "say|reply|answer|ask|tell|add|whisper|murmur|mutter|respond|call|admit|shout|greet|explain|joke";
const ZEGT =
  "zegt?|antwoordt?|vraagt?|fluistert?|mompelt?|roept?|voegt?|vertelt?|grapt?|geeft? toe";
const AFTER_QUOTE = new RegExp(
  `["”]\\s*,?\\s*(?:(?:you|I)\\s+(?:\\w+ly\\s+)?(?:${SAYS})|(?:${ZEGT})\\s+(?:je|jij|ik))\\b`,
  "i",
);
const BEFORE_QUOTE = new RegExp(
  `(?<![\\p{L}])(?:(?:you|I)\\s+(?:\\w+ly\\s+)?(?:${SAYS})|(?:je|jij|ik)\\s+(?:${ZEGT}))\\b[^.!?\\n"“„]{0,60}[,:]\\s*["“„]`,
  "iu",
);
/** The player's message has words of their own to say, so the story may repeat them. */
const SPOKEN = new RegExp(`["“„]|\\b(?:${SAYS}|thank|${ZEGT}|zeg|vraag|bedank)\\b`, "i");
/** A story shorter than this is not cut any further. */
const SHORTEST = 80;

/** Stop the story where the model starts talking for the player, unless their message asked for it. */
export function withoutPlayerLines(story: string, action: string): string {
  if (SPOKEN.test(action)) return story;
  const after = AFTER_QUOTE.exec(story);
  // Back to where that quote opens.
  const opens = after
    ? Math.max(...['"', "“", "„"].map((q) => story.lastIndexOf(q, after.index - 1)))
    : -1;
  const before = BEFORE_QUOTE.exec(story)?.index ?? -1;
  const cuts = [opens, before].filter((at) => at >= 0);
  if (cuts.length === 0) return story;
  const kept = story
    .slice(0, Math.min(...cuts))
    // A mark with the speaker's name belongs to the line that is gone.
    .replace(/\[\[[^\]\n]*\]\]\s*$/, "")
    .trim();
  return kept.length >= SHORTEST ? kept : story;
}
