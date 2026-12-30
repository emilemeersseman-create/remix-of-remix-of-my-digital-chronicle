import { fullName } from "./cast";
import { namedCard } from "./characters";
import { moodOf, type Mood } from "./mood";
import { portraitOf } from "./portraits";
import { deliveriesOf, readPieces, signQuotes } from "./speakers";
import { splitStatus } from "./status";
import type { Campaign, Delivery, FaceMood, MoodPictures, Portrait, Speaker } from "./types";
import { presentNow } from "./witnesses";

// Which of someone's pictures to show. Read from how their lines are said, from what the
// newest reply says about their face, and else from how they feel about the player.
// No AI call: everything was already written for the story itself.

export const FACE_MOODS: Record<FaceMood, string> = {
  happy: "Happy",
  sad: "Sad",
  angry: "Angry",
  afraid: "Afraid",
  flirty: "Flirty",
};
export const ALL_MOODS = Object.keys(FACE_MOODS) as FaceMood[];

const FROM_VOICE: Partial<Record<Delivery, FaceMood>> = {
  happy: "happy",
  sad: "sad",
  angry: "angry",
  shout: "angry",
  afraid: "afraid",
  scream: "afraid",
  seductive: "flirty",
};
/** The face that goes with a way of speaking. */
export const faceFor = (say?: Delivery): FaceMood | null => (say && FROM_VOICE[say]) ?? null;

const FROM_STANDING: Partial<Record<Mood, FaceMood>> = {
  love: "happy",
  warm: "happy",
  hostile: "angry",
  afraid: "afraid",
};

// What a face or body shows, in English and Dutch. Words with other everyday meanings are left out or need company.
const CUES: [FaceMood, string][] = [
  [
    "happy",
    "smil(?:es?|ed|ing)|grin(?:s|ned|ning)?|laugh(?:s|ed|ing)?|chuckl(?:es?|ed|ing)|giggl(?:es?|ed|ing)|beam(?:s|ed|ing) (?:at|with)|cheerful(?:ly)?|happily|joyful(?:ly)?|delighted(?:ly)?|(?:glim)?lach(?:t|te|ten|en|end)?|grijns(?:t|de|den|zen)?|grinnik(?:t|te|ten|en|end)?|giechel(?:t|de|den|en|end)?|straalt|vrolijk|opgewekt|dolblij",
  ],
  [
    "sad",
    "in tears|tears? (?:in|on|down|fills?|filled|runs?|ran|streams?|streamed|wells?|welled|rolls?|rolled|slides?|slid)|tearful(?:ly)?|weep(?:s|ing)?|wept|sob(?:s|bed|bing)?|cr(?:ies|ied|ying)(?! out)|griev(?:es?|ed|ing)|sorrowful(?:ly)?|sadly|huil(?:t|de|den|en|end)|snik(?:t|te|ten|ken|kend)|tranen|bedroefd|verdrietige?|droevige?",
  ],
  [
    "angry",
    "glar(?:es?|ed|ing) (?:at|back)|scowl(?:s|ed|ing)?|snarl(?:s|ed|ing)?|furious(?:ly)?|enraged|seeth(?:es?|ed|ing)|angr(?:y|ily)|(?:jaw|fists?|teeth) (?:clench\\w*|tighten\\w*)|clench(?:es|ed|ing)? (?:his|her|their) (?:jaw|fists?|teeth)|woedende?|razend|boos|briest|balt (?:zijn|haar) vuist\\w*",
  ],
  [
    "afraid",
    "terrified|terror|frightened|fearful(?:ly)?|afraid|trembl(?:es?|ed|ing)|flinch(?:es|ed|ing)?|cower(?:s|ed|ing)?|shudder(?:s|ed|ing)?|(?:goes|went|turns?|turned) (?:very |deathly )?pale|panic(?:s|ked|king)?|angstige?|doodsbang|(?:is|was|wordt|werd|lijkt|kijkt) bang|lijkbleek|verbleekt|beeft|beefde|trilt|trilde|bevende?|trillende?|paniek",
  ],
  [
    "flirty",
    "flirt(?:s|ed|ing|y|atious|atiously)?|seductive(?:ly)?|sultr(?:y|ily)|verleidelijke?|zwoele?|flirterige?|flirtend",
  ],
];
const ANY = new RegExp(
  `(?<!\\p{L})(?:${CUES.map(([, words]) => `(${words})`).join("|")})(?!\\p{L})`,
  "giu",
);
/** "Without a smile", "does not laugh", "a cold smile". */
const DENIED =
  /(?:(?<!\p{L})(?:not|no|never|without|hardly|barely|stops?|stopped|niet|geen|nooit|zonder|nauwelijks)|n['’]t)(?:\s+\p{L}+){0,2}\s*$|(?<!\p{L})(?:cold|thin|bitter|cruel|joyless|humou?rless|mocking|grim|kille?|koude?|bittere?|wrange?|wrede?|spottende?)\s*$/iu;
const SOURED = /^\s+(?:coldly|thinly|bitterly|grimly|cruelly|kil|koud|bitter|wrang|niet\b)/i;

/** Every expression a text names, with its place. */
function expressionsIn(text: string): { mood: FaceMood; at: number }[] {
  const found: { mood: FaceMood; at: number }[] = [];
  for (const m of text.matchAll(ANY)) {
    if (DENIED.test(text.slice(0, m.index)) || SOURED.test(text.slice(m.index + m[0].length)))
      continue;
    found.push({ mood: CUES[m.slice(1).findIndex((g) => g !== undefined)][0], at: m.index });
  }
  return found;
}

/** The feeling of a passage, for the face of whoever tells it. Null when it is even, or mixed. */
export function toneOf(text: string): FaceMood | null {
  const count = new Map<FaceMood, number>();
  for (const { mood } of expressionsIn(text)) count.set(mood, (count.get(mood) ?? 0) + 1);
  const [first, second] = [...count].sort((a, b) => b[1] - a[1]);
  return first && first[1] !== second?.[1] ? first[0] : null;
}

const TITLE =
  /^(the|a|an|old|young|mr|mrs|ms|miss|dr|sir|lady|lord|madame|father|mother|sister|brother|captain|de|het|een|van|von|la|le|oude|jonge|meneer|mevrouw|vader|moeder|zuster|broeder|kapitein)\.?$/i;
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const key = (name: string) => name.trim().toLowerCase();

/** Finds the people a sentence names. A first name counts when only one person has it. */
function nameFinder(people: { name: string; aliases: string[] }[]) {
  const first = (name: string) => name.split(/\s+/)[0];
  const words = people.flatMap(({ name, aliases }) => {
    const short = first(name);
    const own = !TITLE.test(short) && people.filter((p) => first(p.name) === short).length === 1;
    return [name, ...aliases, ...(own ? [short] : [])]
      .filter((w) => w.trim().length > 1)
      .map((word) => ({ word: word.trim(), name }));
  });
  if (words.length === 0) return () => [];
  // The longest name first, so that "Clara Wouters" is not read as another Clara.
  words.sort((a, b) => b.word.length - a.word.length);
  const pattern = new RegExp(
    `(?<!\\p{L})(?:${words.map((w) => escaped(w.word)).join("|")})(?!\\p{L})`,
    "gu",
  );
  return (text: string) =>
    [...text.matchAll(pattern)].map((m) => ({
      at: m.index,
      name: words.find((w) => w.word === m[0])!.name,
    }));
}

/** The player's own face is nobody else's: "you smile", "your tears", "je lacht". */
const PLAYERS = /(?<!\p{L})(?:you|your|jij|je|jouw|uw?)\s+(?:\p{L}+ly\s+)?$/iu;
const SHE = /(?<!\p{L})(?:she|her|zij|ze|haar)(?!\p{L})/iu;
const HE = /(?<!\p{L})(?:he|his|him|hij|zijn|hem)(?!\p{L})/iu;

type Told = Pick<Campaign, "world" | "messages">;

/** How everyone in the newest reply feels at its end, by lower-case name. Only those of whom it tells. */
export function feelingsNow(c: Told): Map<string, FaceMood> {
  const feelings = new Map<string, FaceMood>();
  const reply = c.messages.filter((m) => m.role === "assistant").at(-1);
  if (!reply) return feelings;
  const { content, speakers = [] } = reply;
  const says = deliveriesOf(content, speakers);
  const names = speakers.map((s) => fullName(c, s.name));
  const gender = new Map(speakers.map((s: Speaker, i) => [key(names[i]), s.voice]));
  const others = [...names, ...(reply.present ?? []).map((n) => fullName(c, n))].filter(
    (n) => !namedCard(c.world.characters, n),
  );
  const named = nameFinder([
    ...c.world.characters,
    ...[...new Set(others)].map((name) => ({ name, aliases: [] })),
  ]);

  /** Whom "she" or "he" means at this point. */
  let about: string | null = null;
  for (const { text, speaker } of readPieces(splitStatus(signQuotes(content, speakers)).story)) {
    if (speaker !== null) {
      about = names[speaker];
      const face = faceFor(says[speaker]);
      if (face) feelings.set(key(about), face);
      continue;
    }
    // Quotes nobody was marked for say nothing about a face.
    const plain = text.replace(/["“„«][^"”“»\n]*["”“»]/g, " ").replace(/[*_]/g, "");
    for (const sentence of plain.match(/[^.!?…\n]+/g) ?? []) {
      const people = named(sentence);
      for (const { mood, at } of expressionsIn(sentence)) {
        const before = sentence.slice(0, at);
        if (PLAYERS.test(before)) continue;
        let who = people.filter((p) => p.at < at).at(-1)?.name;
        if (!who && about) {
          const she = SHE.test(before);
          const he = HE.test(before);
          const voice = gender.get(key(about));
          if ((she && voice !== "man") || (he && voice !== "woman")) who = about;
        }
        if (who) feelings.set(key(who), mood);
      }
      about = people[0]?.name ?? about;
    }
  }
  return feelings;
}

const YEAR = /\d{3,4}/;
const CHILD =
  /(?<!\p{L})(?:child|boy|girl|kid|toddler|baby|infant|teen\p{L}*|school(?:boy|girl)|kind|jongen|jongetje|meisje|peuter|kleuter|puber|tiener)(?!\p{L})/iu;

/** Whether someone is a child, as far as their card tells. Children are never flirty. */
export function isChild(c: Pick<Campaign, "world" | "setup">, name: string): boolean {
  const card = namedCard(c.world.characters, name);
  const ancestor = (
    c.world as { generations?: { name: string; bornYear: string; diedYear?: string }[] }
  ).generations?.find((g) => key(g.name) === key(name));
  const about = [card?.who, card?.look].filter(Boolean).join(" ");
  const age = /(\d{1,3})[- ](?:years?|jaar|jarige)|(?:aged|age) (\d{1,3})/i.exec(about);
  if (age) return Number(age[1] ?? age[2]) < 18;
  const born = YEAR.exec(card?.born || ancestor?.bornYear || "")?.[0];
  const now = YEAR.exec(ancestor?.diedYear || c.world.currentDate || c.setup.era || "")?.[0];
  if (born && now && Number(now) >= Number(born)) return Number(now) - Number(born) < 18;
  return CHILD.test(about);
}

type Faces = Pick<Campaign, "world" | "messages" | "setup" | "portraits">;

/** How someone's face looks between two replies. Null for their normal look. */
export function moodNow(c: Faces, name: string, feelings = feelingsNow(c)): FaceMood | null {
  const card = namedCard(c.world.characters, name);
  const standing = moodOf(card?.standing);
  const mood =
    feelings.get(key(card?.name ?? fullName(c, name))) ??
    (standing && FROM_STANDING[standing]) ??
    null;
  return mood === "flirty" && isChild(c, name) ? null : mood;
}

/** The picture for a mood, or the normal one while there is none. */
export function inMood<T extends { image: string; moods?: MoodPictures }>(
  face: T,
  mood: FaceMood | null,
): T {
  const picture = mood && face.moods?.[mood];
  return picture ? ({ ...face, ...picture, mouth: picture.mouth } as T) : face;
}

/** Everyone's portrait as it looks now, or in the mood that is asked for. */
export function facesNow(c: Faces): (name: string, live?: FaceMood | null) => Portrait | undefined {
  const feelings = feelingsNow(c);
  const present = new Set((presentNow(c.messages) ?? []).map((n) => key(fullName(c, n))));
  return (name, live) => {
    const portrait = portraitOf(c, name);
    if (!portrait?.moods) return portrait;
    // What the newest reply tells is about now. Someone elsewhere has only their feelings for the player.
    const here = present.size === 0 || present.has(key(fullName(c, name)));
    const mood = live && !(live === "flirty" && isChild(c, name)) ? live : null;
    return inMood(portrait, mood ?? moodNow(c, name, here ? feelings : new Map()));
  };
}
