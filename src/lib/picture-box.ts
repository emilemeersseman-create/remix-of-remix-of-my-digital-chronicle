import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import { pictureKey, type BoxPicture, type Campaign, type ChatMessage, type Picture, type ShownPicture } from "./types";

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

/** One of the player's own pictures: from the box, or sent along with an action or at the start. */
export type OwnPicture = BoxPicture | Picture;
export const inBox = (p: OwnPicture): p is BoxPicture => "file" in p;

/** Every picture of the player's own, by the id that a reply names it with. */
export const ownPictures = (c: Pick<Campaign, "box" | "messages" | "setup">): Map<string, OwnPicture> =>
  new Map<string, OwnPicture>([
    ...[...(c.setup.pictures ?? []), ...c.messages.flatMap((m) => m.pictures ?? [])].map((p) => [pictureKey(p), p] as const),
    ...(c.box ?? []).map((p) => [p.id, p] as const),
  ]);

/** A picture the storyteller may show with this reply, and what it hears about it. */
export interface Offer {
  id: string;
  note: string;
}

/** The player asks to be shown something, so pictures from before may come again. */
const ASKS =
  /\b(pictures?|photos?|photographs?|pics?|images?|selfies?|drawings?|letters?|portraits?|show|send|see|look|foto'?s?|afbeelding(en)?|plaatjes?|tekening(en)?|brief|portret(ten)?|toon|tonen|stuur|sturen|zien|kijk|bekijk)\b/i;
/** Pictures from the story itself that are offered, the newest ones. */
const MOST_SENT = 10;
/** Letters of the description of such a picture. The storyteller has read it in full before. */
const SENT_LENGTH = 180;

const clip = (s: string, length: number) => (s.length > length ? `${s.slice(0, length).replace(/\s+\S*$/, "")}…` : s);

/** The pictures that may come with the next reply, in the order their notes are numbered for the storyteller. */
export function offeredPictures(c: Pick<Campaign, "box" | "messages" | "world" | "setup">): Offer[] {
  const waiting = waitingPictures(c).map(({ id, note }) => ({ id, note }));
  const last = c.messages.at(-1);
  const asked = last?.role === "user" && ASKS.test(last.content);
  const resting = asked ? new Set<string>() : restingIn(c.messages);

  // The picture that comes with the newest action was only just sent.
  const sent = [
    ...(c.messages.length ? (c.setup.pictures ?? []).map((p) => ({ p, words: p.about ?? "" })) : []),
    ...c.messages.slice(0, -1).flatMap((m) => (m.pictures ?? []).map((p) => ({ p, words: m.content }))),
  ]
    .filter(({ p, words }) => !resting.has(pictureKey(p)) && (words.trim() || p.description))
    .slice(-MOST_SENT)
    .map(({ p, words }) => ({
      id: pictureKey(p),
      note: `(the player sent this one before) ${[words.trim() && `With the words "${clip(words.trim(), 100)}".`, p.description && clip(p.description, SENT_LENGTH)].filter(Boolean).join(" ")}`,
    }));

  const have = new Set(waiting.map((p) => p.id));
  const again = asked
    ? (c.box ?? [])
        .filter((p) => p.note.trim() && !have.has(p.id) && shownBefore(c.messages, p.id))
        .slice(-MOST_SENT)
        .map(({ id, note }) => ({ id, note: `(shown before, so only when the player asks for it) ${note}` }))
    : [];
  return [...waiting, ...again, ...sent];
}

const shownBefore = (messages: ChatMessage[], id: string) => messages.some((m) => m.shown?.id === id);
const restingIn = (messages: ChatMessage[]) =>
  new Set(
    messages
      .filter((m) => m.role === "assistant")
      .slice(-REST)
      .flatMap((m) => (m.shown ? [m.shown.id] : [])),
  );

/** The pictures from the box whose moment has not come yet, or may come again. */
export function waitingPictures(c: Pick<Campaign, "box" | "messages" | "world">): BoxPicture[] {
  const replies = c.messages.filter((m) => m.role === "assistant");
  const shown = new Set(replies.flatMap((m) => (m.shown && !m.shown.hidden ? [m.shown.id] : [])));
  const resting = restingIn(c.messages);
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

/** What the storyteller hears about the pictures it can show. Nothing when there are none. */
export function boxNote(notes: string[]): string {
  if (notes.length === 0) return "";
  return `PICTURES YOU CAN SHOW THE PLAYER. The player gave these pictures for this story, and the app really shows one under your reply when you ask for it. You cannot see them now: the note is all you know. It says what a picture shows and sometimes when it may come.
${notes.map((n, i) => `${i + 1}. ${n.replace(/\s+/g, " ").trim()}`).join("\n")}
To show one, write a line of its own right before the closing Place or Present line, which the app removes:
Picture: <number>
When a character in the scene gives, shows or sends it to the player, name them too: "Picture: <number>, from <name>".
- Show one when this reply truly brings it into the scene: the player arrives there, meets that person or sees that thing, or somebody hands over, shows or sends a picture of it. When the player asks for a picture that is listed here and the person would give it, do so in this reply.
- Never write that the player gets, sees or is sent one of these pictures without that line: then nothing appears on their screen.
- Never more than one per reply, and none when nothing fits. Only being mentioned, remembered or somewhat alike is not enough. A condition in a note must really have been met in the story.
- One that the player sent before is already known to them. Show it again only when somebody in the story shows or sends it, or the player asks.
- Never steer the story towards a picture. The notes are not events, and nobody in the story knows them: do not hint at them or tell what they say before the story gets there by itself.
- In the scene, describe the thing as the note does, and do not make up striking details that the picture could contradict. Never mention the app, the note or its number in the story itself.`;
}

/** The last thing the storyteller reads before it writes, or it forgets the line. */
export const BOX_ENDING =
  'IF ONE OF THE NUMBERED PICTURES COMES INTO THIS REPLY, because somebody gives, sends or shows it or because the scene reaches what its note describes, the line "Picture: <number>" or "Picture: <number>, from <name>" must stand right before the closing Place or Present line. Without it the player sees no picture. This also holds in a conversation.';

const NAME = "(?:picture|photo|image|pic|foto|afbeelding|plaatje)";
const NUM = "(?:no\\.?|nr\\.?|number|#)?\\s*[<\\[(]?(\\d{1,3})\\b";
/** A line that asks for a picture, wherever the storyteller put it. Without a colon, nothing else may stand on it. */
const LINE = new RegExp(
  `^[\\s*_>#\\[(-]*${NAME}[\\s*_]*(?::[\\s*_]*${NUM}(.*)|\\s${NUM}([\\])>*_\\s.]*|[\\s,;–—-]*(?:from|van)\\s.+))$`,
  "i",
);
/** The same inside a sentence, between brackets. */
const INLINE = new RegExp(`[ \\t]*(?:\\[\\[?|\\()\\s*${NAME}[\\s:#|]*${NUM}([^\\])\\n]*)(?:\\]\\]?|\\))`, "gi");
const MARKDOWN = /[ \t]*!\[([^\]\n]*)\]\(([^)\n]*)\)/g;
const NONE = new RegExp(`^[\\s*_>#-]*${NAME}[\\s*_]*:[\\s*_]*(?:none|nobody|no|geen|n\\/a|-|—)?[.*_\\s]*$`, "i");
const PLAYER = /^(you|(the )?player( character)?|nobody|no one|none|jij|speler)$/i;

const giver = (rest: string) => {
  const by = /\b(?:from|van)\s+(.+)$/i
    .exec(rest)?.[1]
    .replace(/[*_`<>[\]"()]/g, "")
    .replace(/\.\s*$/, "")
    .trim();
  return by && !PLAYER.test(by) ? { by } : {};
};

/** Cut the asking for a picture out of a reply, in any shape it comes in, and tell which one it is. */
export function splitPicture(reply: string, offers: Offer[]): { content: string; shown?: ShownPicture } {
  let shown: ShownPicture | undefined;
  const ask = (number: string, rest: string) => {
    const offer = offers[Number(number) - 1];
    if (offer) shown ??= { id: offer.id, ...giver(rest) };
  };
  const lines = reply.split(/\r?\n/);
  const tail = reply.trimEnd().split(/\r?\n/).length - 8;
  const kept = lines.filter((line, i) => {
    const m = LINE.exec(line);
    if (m) ask(m[1] ?? m[3], m[2] ?? m[4]);
    return !m && !(i >= tail && NONE.test(line));
  });
  const content = kept
    .join("\n")
    .replace(INLINE, (_, number: string, rest: string) => {
      ask(number, rest);
      return "";
    })
    .replace(MARKDOWN, (_, alt: string, address: string) => {
      const number = /\d{1,3}/.exec(alt)?.[0] ?? /^\D*(\d{1,3})\D*$/.exec(address)?.[1];
      if (number) ask(number, alt);
      return "";
    });
  return { content: content === reply ? reply : content, ...(shown && { shown }) };
}

const PICTURE_WORD =
  /(?<!\p{L})(pictures?|photos?|photographs?|pics?|images?|selfies?|snapshots?|polaroids?|postcards?|portraits?|drawings?|sketch(es)?|foto(['’]s)?|afbeelding(en)?|plaatjes?|kiekjes?|ansichtkaart(en)?|portret(ten)?|tekening(en)?|schets(en)?)(?!\p{L})/iu;
const REFUSED = /(?<!\p{L})(no|not|never|without|refuses?|cannot|geen|niet|nooit|zonder|weigert)(?!\p{L})|n['’]t(?!\p{L})/iu;
const CONDITION =
  /(?<!\p{L})(only|once|until|unless|after|when|if|not|never|before|alleen|enkel|pas|zodra|nadat|wanneer|als|niet|nooit|tenzij|voordat|tot)(?!\p{L})/iu;

/**
 * The picture a reply clearly brings although the storyteller forgot to ask for it:
 * a photo, drawing or the like turns up, in words that fit one note best.
 */
export function forgottenPicture(reply: string, offers: Offer[], action = ""): ShownPicture | undefined {
  const free = offers
    .map((o) => ({ id: o.id, note: o.note.replace(/^\([^)]*\)\s*/, "") }))
    .filter((o) => !CONDITION.test(o.note) || /^With the words "/.test(o.note));
  const passages = stripLedger(splitSuggestions(reply).story)
    .split(/\n\s*\n/)
    .filter((p) => {
      const lines = p.split(/(?<=[.!?…]["”’']?)\s+/).filter((s) => PICTURE_WORD.test(s));
      return lines.some((s) => !REFUSED.test(s));
    });
  if (passages.length === 0 || free.length === 0) return undefined;
  const told = words(passages.join(" "));
  const scored = free
    .map((o) => {
      const all = [...words(o.note)].filter((w) => !PICTURE_WORD.test(w));
      const shared = all.filter((w) => told.has(w)).length;
      return { id: o.id, shared, enough: shared > 0 && shared >= Math.min(all.length, all.length > 12 ? 3 : 2) };
    })
    .sort((a, b) => b.shared - a.shared);
  const [best, second] = scored;
  if (best.enough && best.shared > (second?.shared ?? 0)) return { id: best.id };
  // With one picture in play, asking for a picture and getting one can only mean that one.
  return offers.length === 1 && PICTURE_WORD.test(action) ? { id: best.id } : undefined;
}

/** The reply without its asking for a picture, and the picture to show with it. */
export function readPicture(reply: string, offers: Offer[], action = ""): { content: string; shown?: ShownPicture } {
  const { content, shown } = splitPicture(reply, offers);
  const found = shown ?? forgottenPicture(content, offers, action);
  return { content, ...(found && { shown: found }) };
}

/** The picture of the player's own to show with a reply. */
export const shownIn = (m: Pick<ChatMessage, "shown">, own?: Map<string, OwnPicture>): OwnPicture | undefined =>
  m.shown && !m.shown.hidden ? own?.get(m.shown.id) : undefined;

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
