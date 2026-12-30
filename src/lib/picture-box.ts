import type { BoxPicture, Campaign, ChatMessage, ShownPicture } from "./types";

/** Longest note, in characters, because every waiting note goes with every message. */
export const NOTE_LENGTH = 300;
/** Notes sent per turn. With more pictures waiting, the ones that seem to fit go first. */
export const MOST_NOTES = 25;
/** Replies before a picture may come again, or after the player took it out of one. */
const REST = 6;

/** Words that say nothing about whether a note fits. */
const COMMON = new Set(
  "about after again also been before door from have here into just know like must niet only over picture show shown shows some than that their them then there they this very want wanneer were what when where which will with your alleen deze door foto haar heeft hier naar onder ook toen voor waar wanneer wordt zijn".split(" "),
);
const words = (s: string) =>
  new Set((s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((w) => !COMMON.has(w)));

/** The pictures that may come with the next reply, in the order their notes are numbered for the storyteller. */
export function waitingPictures(c: Pick<Campaign, "box" | "messages" | "world">): BoxPicture[] {
  const replies = c.messages.filter((m) => m.role === "assistant");
  const shown = new Set(replies.flatMap((m) => (m.shown && !m.shown.hidden ? [m.shown.id] : [])));
  const resting = new Set(replies.slice(-REST).flatMap((m) => (m.shown ? [m.shown.id] : [])));
  const waiting = (c.box ?? []).filter((p) => p.note.trim() && !resting.has(p.id) && (p.again || !shown.has(p.id)));
  if (waiting.length <= MOST_NOTES) return waiting;

  const now = words(
    [c.world.location, ...c.messages.slice(-3).flatMap((m) => [m.content, m.place ?? "", ...(m.present ?? [])])].join(" "),
  );
  // Those that share no word with the scene take turns, so none is left out for good.
  const turn = (replies.length * MOST_NOTES) % waiting.length;
  return waiting
    .map((picture, i) => ({
      picture,
      fits: [...words(picture.note)].filter((w) => now.has(w)).length,
      wait: (i - turn + waiting.length) % waiting.length,
    }))
    .sort((a, b) => b.fits - a.fits || a.wait - b.wait)
    .slice(0, MOST_NOTES)
    .map((p) => p.picture);
}

/** What the storyteller hears about the pictures that wait. Nothing when there are none. */
export function boxNote(notes: string[]): string {
  if (notes.length === 0) return "";
  return `THE PLAYER'S OWN PICTURES. The player made these pictures for this story. You cannot see them: the player's note is all you know, and it says what a picture shows and sometimes when it may come.
${notes.map((n, i) => `${i + 1}. ${n.replace(/\s+/g, " ").trim()}`).join("\n")}
When this reply truly brings what a note describes into the scene (the player arrives there, meets that person, sees that thing, or somebody hands over, shows or sends a picture of it), the app can show the picture under your reply. Ask for it on a line of its own right before the closing Place or Present line, which the app removes:
Picture: <number>
When a character in the scene gives, shows or sends it to the player, name them too: "Picture: <number>, from <name>".
- Most replies bring none; then leave the line out. Never more than one.
- Only being mentioned, remembered or somewhat alike is not enough. A condition in a note must really have been met in the story.
- Never steer the story towards a picture. The notes are not events, and nobody in the story knows them: do not hint at them or tell what they say before the story gets there by itself.
- In the scene, describe the thing as the note does, and do not make up striking details that the picture could contradict. Never mention the app, the note or its number.`;
}

const LINE = /^[\s*_>#-]*Picture[\s*_]*:[\s*_]*(.*)$/i;
const NUMBER = /^(?:no\.?|nr\.?|number|#)?\s*[<[(]?(\d+)\b(.*)$/i;
const PLAYER = /^(you|(the )?player( character)?|nobody|no one|none)$/i;

/** Cut the "Picture: ..." line out of the end of a reply, and tell which waiting picture it asks for. */
export function splitPicture(reply: string, waiting: BoxPicture[]): { content: string; shown?: ShownPicture } {
  const lines = reply.trimEnd().split(/\r?\n/);
  // Only among the closing lines, so that a line of the story itself is never taken.
  const from = Math.max(0, lines.length - 8);
  const at = lines.findIndex((l, i) => {
    const said = i >= from && LINE.exec(l)?.[1].trim();
    return said !== undefined && said !== false && (NUMBER.test(said) || /^(none|nobody|no|n\/a|-|—)?[.*_]*$/i.test(said));
  });
  if (at === -1) return { content: reply };
  const content = [...lines.slice(0, at), ...lines.slice(at + 1)].join("\n");
  const [, number, rest] = NUMBER.exec(LINE.exec(lines[at])![1].trim()) ?? [];
  const picture = waiting[Number(number) - 1];
  if (!picture) return { content };
  const by = /\bfrom\s+(.+)$/i
    .exec(rest)?.[1]
    .replace(/[*_`<>[\]"()]/g, "")
    .replace(/\.\s*$/, "")
    .trim();
  return { content, shown: { id: picture.id, ...(by && !PLAYER.test(by) && { by }) } };
}

/** The picture from the box to show with a reply. */
export const shownIn = (m: Pick<ChatMessage, "shown">, box: BoxPicture[] = []): BoxPicture | undefined =>
  m.shown && !m.shown.hidden ? box.find((p) => p.id === m.shown!.id) : undefined;

/** The campaign with the picture taken out of one reply. It stays in the box. */
export const withoutShown = (c: Campaign, messageId: string): Campaign => ({
  ...c,
  messages: c.messages.map((m) => (m.id === messageId && m.shown ? { ...m, shown: { ...m.shown, hidden: true } } : m)),
});

export const withBoxPicture = (c: Campaign, p: BoxPicture): Campaign => ({ ...c, box: [...(c.box ?? []), p] });

export const changeBoxPicture = (c: Campaign, id: string, change: Partial<BoxPicture>): Campaign => ({
  ...c,
  box: c.box?.map((p) => (p.id === id ? { ...p, ...change } : p)),
});

export const withoutBoxPicture = (c: Campaign, id: string): Campaign => ({ ...c, box: c.box?.filter((p) => p.id !== id) });

/** Its name in the backup folder, such as "the-medici-castle-1f2e3d4c.jpg". */
export function boxFile(title: string, name: string, id: string): string {
  const slug = (s: string) =>
    s.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase().slice(0, 40).replace(/^-+|-+$/g, "");
  return `${[slug(title), slug(name.replace(/\.[a-z0-9]+$/i, "")), id.slice(0, 8)].filter(Boolean).join("-")}.jpg`;
}
