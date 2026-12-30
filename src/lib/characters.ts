import type { Character, LedgerEntry, Tie, TieKind } from "./types";

/** Full cards sent with one action; anyone else in the campaign gets one line. */
const MAX_FULL_CARDS = 8;
/** One-line entries sent; characters beyond this are listed by name only. */
const MAX_LINES = 60;
/** Of a very long history, the AI sees how it began and the latest moments. The card keeps all of it. */
const FIRST_MOMENTS = 5;
const LAST_MOMENTS = 15;
/** Messages that count as the current scene, besides the player's new action. */
const SCENE_MESSAGES = 4;

const TEXT_FIELDS = ["who", "look", "nature", "wants", "standing", "lastSeen", "family", "born", "died"] as const;
const LIST_FIELDS = ["aliases", "history", "knows"] as const;

/** A change to one card. `newName` renames it, for example once a full name is learned. */
export type CharacterUpdate = Partial<Omit<Character, "ties">> & {
  name: string;
  newName?: string;
  /** "none" ends the earlier bonds with someone. */
  ties?: (Omit<Tie, "kind"> & { kind: TieKind | "none" })[];
};

export const TIE_KINDS: TieKind[] = ["love", "friend", "hate", "owes", "family", "works for"];

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v : [v]).map(text).filter(Boolean);

function addNew(old: string[], added: string[]): string[] {
  const seen = new Set(old.map(norm));
  return [...old, ...added.filter((s) => !seen.has(norm(s)) && seen.add(norm(s)))];
}

type TieUpdate = NonNullable<CharacterUpdate["ties"]>;

function readTies(raw: unknown): TieUpdate {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((t): TieUpdate => {
    const to = text(t?.to);
    const kind = text(t?.kind).toLowerCase();
    if (!to || PLAYER.test(to)) return [];
    if (kind === "none") return [{ to, kind, what: "" }];
    const known = TIE_KINDS.find((k) => k === kind);
    return known ? [{ to, kind: known, what: text(t.what) }] : [];
  });
}

const PLAYER = /^(you|(the )?player( character)?)$/i;

/** One bond of a kind per person. Family stays family, also when "none" ends the rest. */
function mergeTies(old: Tie[] = [], added: CharacterUpdate["ties"] = []): Tie[] {
  let ties = old;
  for (const { to, kind, what } of added) {
    const about = (t: Tie) => norm(t.to) === norm(to);
    ties =
      kind === "none"
        ? ties.filter((t) => !about(t) || t.kind === "family")
        : [...ties.filter((t) => !about(t) || t.kind !== kind), { to, kind, what }];
  }
  return ties;
}

/** Only the bonds from these changes, for people who have a card. Their order stays the same. */
export function withTies(cards: Character[], updates: CharacterUpdate[]): Character[] {
  const result = [...cards];
  for (const u of updates) {
    const i = findCard(result, u.name);
    if (i >= 0 && u.ties?.length) result[i] = { ...result[i], ties: mergeTies(result[i].ties, u.ties) };
  }
  return result;
}

/** Read card changes from the AI, skipping anything malformed. */
export function readUpdates(raw: unknown): CharacterUpdate[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const name = text(r?.name);
    if (!name) return [];
    const u: CharacterUpdate = { name };
    if (text(r.newName)) u.newName = text(r.newName);
    for (const f of TEXT_FIELDS) if (text(r[f])) u[f] = text(r[f]);
    for (const f of LIST_FIELDS) if (list(r[f]).length) u[f] = list(r[f]);
    const ties = readTies(r.ties);
    if (ties.length) u.ties = ties;
    return [u];
  });
}

/** Cards from saved or imported data, made safe to use. */
export function readCharacters(raw: unknown): Character[] {
  return mergeCharacters([], readUpdates(raw));
}

function findCard(cards: Character[], name: string): number {
  const n = norm(name);
  const exact = cards.findIndex((c) => norm(c.name) === n);
  if (exact >= 0) return exact;
  const byAlias = cards.flatMap((c, i) => (c.aliases.some((a) => norm(a) === n) ? [i] : []));
  return byAlias.length === 1 ? byAlias[0] : -1;
}

/** The card of a person, also found by an earlier name or a nickname. */
export const namedCard = (cards: Character[], name: string): Character | undefined => cards[findCard(cards, name)];

/**
 * Apply changes to the cards. Cards, past moments and knowledge are only ever
 * added to; a blank never replaces something known. The latest changed cards go last.
 */
export function mergeCharacters(cards: Character[], updates: CharacterUpdate[]): Character[] {
  const result = [...cards];
  for (const u of updates) {
    const i = findCard(result, u.name);
    const old: Character =
      i >= 0
        ? result.splice(i, 1)[0]
        : { name: u.name, aliases: [], who: "", look: "", wants: "", standing: "", history: [], knows: [], lastSeen: "" };
    const next: Character = { ...old };
    for (const f of TEXT_FIELDS) if (u[f]) next[f] = u[f];
    for (const f of LIST_FIELDS) next[f] = addNew(old[f], u[f] ?? []);
    if (u.ties) next.ties = mergeTies(old.ties, u.ties);
    // Never take over a name that already belongs to someone else's card.
    if (u.newName && !result.some((c) => norm(c.name) === norm(u.newName!))) {
      next.aliases = addNew(next.aliases, [old.name]);
      next.name = u.newName;
    }
    next.aliases = next.aliases.filter((a) => norm(a) !== norm(next.name));
    result.push(next);
  }
  return result;
}

/**
 * Update cards and relationship lines together. Relationship lines are kept for
 * groups; a line about someone who has a card moves onto that card.
 */
export function mergePeople(
  old: { characters: Character[]; relationships: LedgerEntry[] },
  updates: CharacterUpdate[],
  relationshipUpdates: LedgerEntry[] = [],
): { characters: Character[]; relationships: LedgerEntry[] } {
  let characters = mergeCharacters(old.characters, updates);
  const updated = new Set(updates.filter((u) => u.standing).map((u) => findCard(characters, u.newName ?? u.name)));
  const relationships: LedgerEntry[] = [];
  const standings: CharacterUpdate[] = [];
  const put = (line: LedgerEntry, isNew: boolean) => {
    const card = findCard(characters, line.label);
    if (card >= 0) {
      const standing = [line.value, line.note].filter(Boolean).join("; ");
      if (isNew ? !updated.has(card) : !characters[card].standing) standings.push({ name: characters[card].name, standing });
      return;
    }
    const i = relationships.findIndex((r) => norm(r.label) === norm(line.label));
    if (i >= 0) relationships[i] = { ...relationships[i], ...line };
    else relationships.push(line);
  };
  for (const line of old.relationships) put(line, false);
  for (const line of relationshipUpdates) put(line, true);
  characters = mergeCharacters(characters, standings);
  return { characters, relationships };
}

const TITLES = new Set(
  "the a an old young mr mrs ms miss dr sir lord lady dame count countess baron baroness duke duchess prince princess king queen father mother brother sister uncle aunt captain colonel general major sergeant officer detective judge doctor professor saint herr frau fräulein monsieur madame mademoiselle don donna doña von van der den de la le du di da".split(" "),
);
const words = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];

/** Last position at which any of the phrases occurs as whole words, or -1. */
function lastMention(haystack: string, phrases: string[]): number {
  let last = -1;
  for (const p of phrases) {
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const m of haystack.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "gu"))) {
      last = Math.max(last, m.index);
    }
  }
  return last;
}

/** Positions in `cards` of the characters named in the text, latest mention first. */
export function namedIn(cards: Character[], story: string, playerWords = ""): number[] {
  const nameWords = cards.map((c) => words(c.name).filter((w) => /^\p{Lu}/u.test(w) && w.length > 2 && !TITLES.has(w.toLowerCase())));
  const owners = new Map<string, number>();
  for (const ws of nameWords) for (const w of new Set(ws)) owners.set(w, (owners.get(w) ?? 0) + 1);
  const storyLower = story.toLowerCase();
  const playerLower = playerWords.toLowerCase();

  return cards
    .map((c, i) => {
      // A first name always counts. A shared surname does not, or one mention would call up a whole family.
      const single = nameWords[i].filter((w, k) => k === 0 || owners.get(w) === 1);
      const phrases = [c.name, ...c.aliases].map(norm).filter((p) => p.length > 1);
      const inPlayer = lastMention(playerLower, [...phrases, ...single.map((w) => w.toLowerCase())]);
      const at =
        inPlayer >= 0
          ? story.length + inPlayer
          : Math.max(lastMention(storyLower, phrases), lastMention(story, single));
      return { i, at };
    })
    .filter((x) => x.at >= 0)
    .sort((a, b) => b.at - a.at)
    .map((x) => x.i);
}

function moments(history: string[]): string {
  if (history.length <= FIRST_MOMENTS + LAST_MOMENTS) return history.join(" | ");
  return [...history.slice(0, FIRST_MOMENTS), "(…)", ...history.slice(-LAST_MOMENTS)].join(" | ");
}

export function fullCard(c: Character, withKnows = true, withBonds = false): string {
  const lines: [string, string | undefined][] = [
    ["Also called", c.aliases.join(", ")],
    ["Who", c.who],
    ["Born", c.born],
    ["Died", c.died],
    ["Family", c.family],
    ["Ties", withBonds ? c.ties?.map((t) => `${t.kind} ${t.to}${t.what && ` (${t.what})`}`).join(" | ") : ""],
    ["Look and voice", c.look],
    ["Nature", c.nature],
    ["Wants", c.wants],
    ["Standing with the player", c.standing],
    ["History with the player", moments(c.history)],
    ["Knows", withKnows ? c.knows.join(" | ") : ""],
    ["Last seen", c.lastSeen],
  ];
  return [`### ${c.name}`, ...lines.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`)].join("\n");
}

function shortCard(c: Character): string {
  return `- ${c.name}: ${[c.who, c.standing, c.died && `died ${c.died}`].filter(Boolean).join("; ") || "met"}`;
}

/** The characters as the AI reads them: full cards for those named, a line for the rest. */
export function describeCharacters(cards: Character[], named: number[], maxFull = MAX_FULL_CARDS, inScene?: string[], withBonds = false): string {
  if (cards.length === 0) return "(no one recorded yet)";
  const full = named.slice(0, maxFull);
  const rest = cards.filter((_, i) => !full.includes(i)).reverse();
  return [
    ...full.map((i) => fullCard(cards[i], !inScene || inScene.includes(cards[i].name), withBonds)),
    rest.length ? `### Others in the story\n${rest.slice(0, MAX_LINES).map(shortCard).join("\n")}` : "",
    rest.length > MAX_LINES ? `Also met long ago: ${rest.slice(MAX_LINES).map((c) => c.name).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Characters for the storyteller, chosen by who is named in the current scene.
 * What someone knows is left out when they are known not to be `inScene`.
 */
export function sceneCharacters(cards: Character[], recent: { content: string }[], action: string, inScene?: string[]): string {
  const scene = recent.slice(-SCENE_MESSAGES).map((m) => m.content).join("\n");
  return describeCharacters(cards, namedIn(cards, scene, action), MAX_FULL_CARDS, inScene);
}
