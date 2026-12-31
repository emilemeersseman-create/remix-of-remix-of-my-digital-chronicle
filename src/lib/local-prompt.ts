import { withOocReminder } from "./ooc";
import { scenePaceNote, type ScenePace } from "./scene-pace";
import { splitStatus, type StatusLine } from "./status";
import { splitPlace, splitPresent, withWitnesses } from "./witnesses";

// What a small model on the player's computer gets for a turn. The usual prompt
// is far too long for one: it loses the scene and the format. So this says the
// same in fewer words, and puts the player's action and the format last,
// because a small model follows what it read last.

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

export function localMessages(t: LocalTurn): Message[] {
  const parts = t.chat.map(apart);
  const last = parts.filter((p) => p.message.role === "assistant").at(-1);
  const status =
    parts.filter((p) => p.status.length > 0).at(-1)?.status ??
    (t.ledger ? splitStatus(`Ledger\n${t.ledger}`).status : []);
  const talk = t.pace === "talk";
  const showLedger = !talk && t.ledgerLabels.length > 0;
  const ledger = t.ledgerLabels.map((label) => {
    const value = status.find((s) => s.label.toLowerCase() === label.toLowerCase())?.value;
    return `- **${label}**: ${value?.replace(/\n/g, ", ") ?? "<fill in>"}`;
  });

  const system = `You are the storyteller of a roleplay for one player. The player is "you" in the story.

RULES:
- Go on from the exact moment where the last scene stopped. Never go back to an earlier scene, and never repeat it.
- First carry out what the player's newest message says. When it moves time on, such as "Continue to Wednesday morning", the night or the days are over: begin at that new moment, with the place and the people who fit it.
- Never write what the player says, thinks or decides. Only the others and the world react.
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

  const ending = [
    ...(showLedger ? ["---", ...ledger] : []),
    "---",
    "**What will you do?**",
    "- <something the player could do now, starting with I>",
    '- "<something the player could say now>"',
    "- <something different the player could do>",
    ...(showLedger ? [] : ["Place: <building or spot>, <town>"]),
    "Present: <names of the others in this scene, or nobody>",
  ].join("\n");

  const action = `NOTES FOR YOU, NOT PART OF THE STORY
${t.now}

PEOPLE:
${head(t.cards, 3000)}

${head(t.matters, 1200)}

THE PLAYER'S STANDING ORDERS:
${tail(list([...t.rulings, ...t.corrections]) || "(none)", 1500)}
${t.pace === "normal" ? "" : `\n${scenePaceNote(t.pace)}\n`}
${last ? `THE LAST SCENE STOPPED HERE:\n${tail(last.story.trim(), 700)}\n\n` : ""}THE PLAYER'S NEWEST MESSAGE:
${withOocReminder(t.action)}

Now write what happens next because of that message. After the story, end with exactly these lines${showLedger ? ", changing only the values that this scene changed" : ""}:

${ending}`;

  return [
    { role: "system", content: system },
    ...newest(parts.map((p) => p.message)),
    { role: "user", content: action },
  ];
}
