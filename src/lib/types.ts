import type { CampaignForm } from "./new-campaign";
import type { Mouth } from "./talking-photo";
import type { ScenePace } from "./scene-pace";

export type Role = "user" | "assistant" | "system";

export type Pace = "destitute" | "glacial" | "grounded" | "brisk" | "legendary";

export const PACE_OPTIONS: { id: Pace; label: string; blurb: string }[] = [
  { id: "destitute", label: "Destitute", blurb: "Generational poverty. Survival is the goal. Most lifetimes end no richer than they began." },
  { id: "glacial", label: "Glacial", blurb: "Punishingly historical. Generations to build a fortune. Setbacks are common." },
  { id: "grounded", label: "Grounded", blurb: "Realistic. Wealth compounds slowly through patient work and a few breaks." },
  { id: "brisk", label: "Brisk", blurb: "Novelistic. Years, not decades. Bold moves pay off if you take real risks." },
  { id: "legendary", label: "Legendary", blurb: "Arcade. You ascend quickly. Luck favors you. For power-fantasy runs." },
];

export const PACE_GUIDANCE: Record<Pace, string> = {
  destitute:
    "PACING: DESTITUTE. The player begins in real, historically-accurate poverty: a serf, a labourer, a fisherman's child, an indentured apprentice, a tenant farmer one bad harvest from ruin. Income is hand-to-mouth; almost everything earned is consumed by rent, tithes, food, illness, and tax. Saving a single coin is an event. Bad luck is constant: blight, accidents, conscription, dishonest masters, broken tools, sick children, exploitative landlords, debt that compounds faster than wages. A LIFETIME of brutal labour might only buy a slightly less wretched position for one's children. Climbing out of this station should require MULTIPLE GENERATIONS — when the current character dies (of disease, war, exhaustion, childbirth, accident), continue with their heir, who inherits the family's accumulated tiny gains, debts, reputation and grudges. Never let the player vault into the merchant or gentry class within a single lifetime; even reaching the lower artisan class is a multi-generation triumph. Frame each turn with the weight of subsistence: hunger, cold, fatigue, the price of bread, the watching eyes of those above them.",
  glacial:
    "PACING: GLACIAL. Wealth grows only through years of grinding labor, inheritance, or rare windfalls. A successful merchant in this era might double their capital over a DECADE, not a year. Most ventures yield modest returns; many fail outright. Reverses (bad harvests, shipwrecks, plagues, wars, defaulting clients, taxation, theft, fraud, family obligations) should occur regularly and bite hard. The player should NEVER become the richest person in the room, let alone the world, without decades of in-world time and dramatic, earned reversals. Apply heavy friction: bribes, guild dues, lost ships, dishonest partners. Be willing to shrink the player's net worth.",
  grounded:
    "PACING: GROUNDED. Wealth compounds at a believable historical rate (single-digit annual returns are typical; double-digit is exceptional). A clever, well-positioned operator can build a serious fortune over 10–25 in-world years. Setbacks happen often enough to matter — perhaps one meaningful reverse every few in-world months. Do not let the player snowball into world-historic riches inside a handful of years; if their actions trend that way, introduce credible obstacles (rivals, political shifts, lawsuits, market crashes, family crises).",
  brisk:
    "PACING: BRISK. Novelistic pacing — bold, well-reasoned moves pay off within months to a few years. The player can become regionally significant in 5–10 in-world years, but global prominence still takes a full lifetime arc. Maintain consequence: every big win should plant the seed of a future threat (rivals, enemies, regulatory backlash). Avoid runaway compounding without earned drama.",
  legendary:
    "PACING: LEGENDARY. Power-fantasy mode. Schemes succeed often, luck breaks the player's way, and ascension is fast. Still keep the world coherent — name real rivals, factions and historical events — but do not throttle growth. Reserve setbacks for moments of high drama.",
};


export interface Picture {
  id: string;
  name: string;
  /** What the AI saw in the picture, so later turns still know it. */
  description?: string;
  /** For a picture from the "new campaign" page: what it is about. */
  about?: string;
  /** The entry that takes over the description, so it is only sent when that entry is. */
  target?: { list: "characters" | "matters" | "leverage"; key: string };
}

/** What tells one picture from another. */
export const pictureKey = (p: Picture): string => p.id;

/** Someone who starts speaking at a place in a reply. */
export interface Speaker {
  /** Where their quote starts in the text. */
  at: number;
  name: string;
  voice?: "woman" | "man";
  /** How they say it, when that is not in a normal voice. */
  say?: Delivery;
}

export type Delivery =
  | "whisper"
  | "soft"
  | "shout"
  | "scream"
  | "happy"
  | "sad"
  | "angry"
  | "afraid"
  | "seductive";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  ts: number;
  pictures?: Picture[];
  /** On a reply: who says what. Missing in replies from before this was kept. */
  speakers?: Speaker[];
  /** On a reply: where the scene is, when the storyteller names it apart from the ledger. */
  place?: string;
  /** On a reply: who witnessed the scene. Missing when unknown, as in replies from before this was kept. */
  present?: string[];
  /** On a reply: one of the player's own pictures that came with it, see `picture-box.ts`. */
  shown?: ShownPicture;
  /** The scene pace it was written at, when that was not the normal one. */
  pace?: ScenePace;
}

/** A picture of the player's own that waits for its moment in the story. The picture itself is kept apart, see `album.ts`. */
export interface BoxPicture {
  id: string;
  /** What it shows and when it fits, in the player's words. All the AI ever knows of it. */
  note: string;
  /** Its name in the backup folder. */
  file: string;
  /** May come more than once. */
  again?: boolean;
}

/** One of the player's own pictures that came with a reply. */
export interface ShownPicture {
  /** Of a picture in the box, or the key of one the player sent in the story. */
  id: string;
  /** The character who gave, showed or sent it. */
  by?: string;
  /** The player took it out of the reply, so it can still come later. */
  hidden?: boolean;
}

export interface LedgerEntry {
  label: string;
  value: string; // free-form: "£12,000", "120 ducats", etc.
  note?: string;
}

/** A single character's life within a multi-generation chronicle. */
export interface GenerationEntry {
  name: string;
  relation: string; // "founder", "eldest son of X", "granddaughter of Y"
  bornYear: string;
  diedYear?: string;
  notes: string; // one-line legacy
}

/** How one character is bound to another, for the relationship web. */
export type TieKind = "love" | "friend" | "hate" | "owes" | "family" | "works for";

export interface Tie {
  to: string;
  kind: TieKind;
  /** In a few words, such as "sister" or "owes him 200 guilders". */
  what: string;
}

/** What the player chose about someone's theme music. */
export interface ThemeChoice {
  /** Missing means that the app decides who matters. */
  play?: "always" | "never";
  /** How many times the player asked for another melody. */
  turn?: number;
}

/** Everything remembered about one character. The app never deletes a card. */
export interface Character {
  name: string;
  aliases: string[];
  who: string;
  look: string; // appearance, manner and way of speaking
  nature?: string; // temperament, values, attachments; missing until the bookkeeper has filled it in
  wants: string;
  standing: string; // how they feel about the player now
  history: string[]; // moments shared with the player, oldest first
  knows: string[]; // what they know, including secrets
  lastSeen: string;
  family?: string;
  /** Bonds with other characters, as far as the player knows. Never sent to the storyteller. */
  ties?: Tie[];
  born?: string;
  died?: string;
}

/** A loan, promise or scheme that is still running, which the story returns to when it falls due. */
export interface Matter {
  id: string; // m1, m2, … so the AI can change one without repeating it
  what: string;
  who: string;
  due: string; // in-world date, empty when none was set
  /** How it ended. Ended matters stay in the app and are no longer sent to the AI. */
  outcome?: string;
}

/** A secret about someone, a private matter of the player's own, or a favour someone owes the player. */
export interface Leverage {
  id: string; // s1, s2, …
  kind: "secret" | "own" | "favour";
  person: string; // empty for the player's own
  what: string;
  /** Everyone besides the player who knows the secret, by the name on their card. */
  knownBy: string[];
  /** What came of it, once used up. */
  outcome?: string;
}

export interface WorldState {
  netWorth: string;
  currency: string;
  /** Recurring income (per period). Listed BEFORE expenses and net worth for correct mental accounting. */
  incomeStreams: LedgerEntry[];
  /** Recurring expenses (rent, food, tithes, wages paid out, debt service). */
  expenses: LedgerEntry[];
  assets: LedgerEntry[];
  liabilities: LedgerEntry[];
  /** One card per character, latest changed last. */
  characters: Character[];
  matters: Matter[];
  leverage: Leverage[];
  relationships: LedgerEntry[]; // families, factions and other groups, and their standing
  keyFacts: string[]; // durable lore the AI must remember
  /** Permanent dated chronicle of major events. Append-only. The AI's long-term memory. */
  chronicle: string[];
  /** Lineage of characters the player has inhabited (for generational play). */
  generations: GenerationEntry[];
  currentDate: string; // in-world date
  location: string;
}

/** The player's word from outside the story, which the AI must always follow. */
export interface Ruling {
  id: string;
  text: string;
  ts: number;
  /** The message it was written in as "(OOC: ...)". Undoing that message takes the ruling back. */
  messageId?: string;
}

/** A change the player made to the record, and how many messages there were at that moment. */
export interface Correction {
  text: string;
  at: number;
}

/** A question asked outside the story. */
export interface Aside {
  id: string;
  question: string;
  answer: string;
  /** What the AI offers to add to the story, in one or two sentences. */
  note: string;
  added?: boolean;
}

/** The record as it was before a batch of messages was folded in, so that batch can be undone. */
export interface Checkpoint {
  summary: string;
  summarizedThrough: number;
  charactersThrough?: number;
  world: WorldState;
}

/** Someone's face, as a small JPEG data URL. */
export interface Portrait {
  image: string;
  from: "painted" | "uploaded";
  /** The same face in other moods. `image` is the neutral one. */
  moods?: MoodPictures;
}

/** What a face can show besides its normal look. */
export type FaceMood = "happy" | "sad" | "angry" | "afraid" | "flirty";

export interface MoodPicture {
  image: string;
  from: "painted" | "uploaded";
  /** Where the lips and eyes are, for when this face narrates. */
  mouth?: Mouth;
}

export type MoodPictures = Partial<Record<FaceMood, MoodPicture>>;

/** A character who narrates the campaign instead of the app's own narrator. */
export interface CharacterNarrator {
  name: string;
  voice: "woman" | "man";
  /** A picture for narrating only. Without it, the character's portrait is shown. */
  image?: string;
  /** Where the lips are, and in which picture. */
  lips?: { of: string; mouth: Mouth };
}

/** A painted view of a place, as a wide JPEG data URL. */
export interface PaintedPlace {
  image: string;
  /** The time of day in the picture. */
  light: "morning" | "day" | "evening" | "night";
}

/** A painted scene in the album. The picture itself is kept apart, see `album.ts`. */
export interface Painting {
  id: string;
  /** The reply it shows. That reply may have been taken back since. */
  messageId: string;
  /** How many messages came before that reply. */
  at: number;
  ts: number;
  where: string;
  when: string;
  /** Its name in the backup folder. */
  file: string;
  /** Whose portraits the painter was given. */
  faces?: string[];
  second?: boolean;
  milder?: number;
}

export interface Campaign {
  id: string;
  title: string;
  setup: {
    persona: string;
    era: string;
    setting: string;
    tone: string;
    pace: Pace;
    pictures?: Picture[];
    /** What the player asked for in the first scene. */
    scene?: string;
    /** For a campaign in the world of an earlier one: what happened there. */
    past?: string;
  };
  /** The "new campaign" page as it was filled in, to start from again. */
  form?: CampaignForm;
  /** The record at the very start, before any message. */
  origin?: WorldState;
  /** How the next reply is told. Missing means normal. */
  scenePace?: ScenePace;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  summary: string;
  summarizedThrough: number;
  /** Index in messages[] up to which character cards are filled in. Missing in campaigns from before cards. */
  charactersThrough?: number;
  world: WorldState;
  rulings?: Ruling[];
  corrections?: Correction[];
  asides?: Aside[];
  /** Faces by the lower-case name of whom they show. Never sent to the AI. */
  portraits?: Record<string, Portrait>;
  narrator?: CharacterNarrator;
  /** The voice the player chose for someone, by lower-case name. */
  voices?: Record<string, string>;
  /** Theme music, by lower-case name. Never sent to the AI. */
  themes?: Record<string, ThemeChoice>;
  /** Painted views of places, by a short form of their name. */
  places?: Record<string, PaintedPlace>;
  /** True to show the drawn backdrop although there is a painted one. */
  drawnPlaces?: boolean;
  /** The player's own pictures for the story, oldest first. */
  box?: BoxPicture[];
  /** Every painted scene, oldest first. */
  paintings?: Painting[];
  /** For a "what if" path: the campaign it was copied from, and how many messages they share. */
  branch?: { from: string; at: number };
  /** Oldest first. The older ones are spaced out. */
  checkpoints?: Checkpoint[];
}

export const emptyWorld = (): WorldState => ({
  netWorth: "Unknown",
  currency: "",
  incomeStreams: [],
  expenses: [],
  assets: [],
  liabilities: [],
  characters: [],
  matters: [],
  leverage: [],
  relationships: [],
  keyFacts: [],
  chronicle: [],
  generations: [],
  currentDate: "",
  location: "",
});
