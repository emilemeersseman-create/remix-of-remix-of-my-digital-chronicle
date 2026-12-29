import { namedCard } from "./characters";
import type { Scene } from "./witnesses";
import type { Character, Leverage, Matter } from "./types";

/** Most entries of each list sent with one action; the app keeps all of them. */
const MAX_SENT = 40;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const names = (v: unknown) => (Array.isArray(v) ? v : []).map(text).filter(Boolean);
const objects = (raw: unknown): Record<string, unknown>[] =>
  (Array.isArray(raw) ? raw : []).filter((r) => r && typeof r === "object");

const readKind = (v: unknown): Leverage["kind"] => (v === "favour" || v === "own" ? v : "secret");

/** Still running, or still usable. */
export const isOpen = (d: { outcome?: string }) => !d.outcome;

export function nextId(list: { id: string }[], letter: "m" | "s"): string {
  const used = list.map((d) => Number(d.id.slice(1))).filter(Number.isFinite);
  return `${letter}${Math.max(0, ...used) + 1}`;
}

/** Add or change entries by id. An entry that ended keeps its place in the list and never reopens by itself. */
function merge<T extends { id: string; outcome?: string }>(
  old: T[],
  raw: unknown,
  letter: "m" | "s",
  read: (r: Record<string, unknown>, before?: T) => Omit<T, "id" | "outcome"> | null,
  same: (a: Omit<T, "id" | "outcome">, b: T) => boolean,
): T[] {
  const list = [...old];
  for (const r of objects(raw)) {
    const outcome = text(r.outcome) || undefined;
    let i = list.findIndex((d) => d.id === text(r.id));
    if (i === -1) {
      const fresh = read(r);
      if (!fresh) continue;
      i = list.findIndex((d) => same(fresh, d));
      if (i === -1) {
        // Made and settled in one go: nothing to keep track of.
        if (!outcome) list.push({ ...fresh, id: nextId(list, letter) } as T);
        continue;
      }
    }
    if (!isOpen(list[i])) continue;
    const next = read(r, list[i]);
    if (next) list[i] = { ...list[i], ...next, ...(outcome && { outcome }) };
  }
  return list;
}

/** Apply the bookkeeper's changes to the open matters. */
export function mergeMatters(old: Matter[], raw: unknown): Matter[] {
  return merge<Matter>(
    old,
    raw,
    "m",
    (r, before) => {
      const what = text(r.what) || before?.what;
      if (!what) return null;
      return { what, who: text(r.who) || before?.who || "", due: text(r.due) || before?.due || "" };
    },
    // The same promise with another date, such as next month's rent, is a new matter once the first has ended.
    (a, b) => norm(a.what) === norm(b.what) && (isOpen(b) || norm(a.due) === norm(b.due)),
  );
}

/** Apply the bookkeeper's changes to the secrets and favours. People go by the name on their card. */
export function mergeLeverage(old: Leverage[], raw: unknown, cards: Character[]): Leverage[] {
  const card = (name: string) => namedCard(cards, name)?.name ?? name;
  return merge<Leverage>(
    old,
    raw,
    "s",
    (r, before) => {
      const what = text(r.what) || before?.what;
      const person = card(text(r.person) || before?.person || "");
      const kind = before?.kind ?? readKind(r.kind);
      if (!what || (!person && kind !== "own")) return null;
      const known = [...(before?.knownBy ?? []), ...names(r.knownBy)].map(card);
      return {
        kind,
        person,
        what,
        knownBy: [...new Set(known)].filter((n) => norm(n) !== "player"),
      };
    },
    (a, b) =>
      a.kind === b.kind && norm(a.person) === norm(b.person) && norm(a.what) === norm(b.what),
  );
}

/** Entries from saved or imported data, made safe to use. */
function readSaved<T extends { id: string }>(
  raw: unknown,
  letter: "m" | "s",
  read: (r: Record<string, unknown>) => T,
): T[] {
  const list: T[] = [];
  for (const r of objects(raw)) {
    if (!text(r.what)) continue;
    const entry = read(r);
    if (!/^\w\d+$/.test(entry.id) || list.some((d) => d.id === entry.id))
      entry.id = nextId(list, letter);
    list.push(entry);
  }
  return list;
}

const ended = (r: Record<string, unknown>) => (text(r.outcome) ? { outcome: text(r.outcome) } : {});

export const readMatters = (raw: unknown): Matter[] =>
  readSaved(raw, "m", (r) => ({
    id: text(r.id),
    what: text(r.what),
    who: text(r.who),
    due: text(r.due),
    ...ended(r),
  }));

export const readLeverage = (raw: unknown): Leverage[] =>
  readSaved(raw, "s", (r) => ({
    id: text(r.id),
    kind: readKind(r.kind),
    person: text(r.person),
    what: text(r.what),
    knownBy: names(r.knownBy),
    ...ended(r),
  }));

function matterLine(m: Matter): string {
  return `${m.what}${m.who ? ` (with ${m.who})` : ""}; due: ${m.due || "no date"}`;
}

function leverageLine(l: Leverage): string {
  if (l.kind === "favour") return `${l.person} owes the player a favour: ${l.what}`;
  const subject = l.kind === "own" ? "The player's own secret" : `Secret about ${l.person}`;
  return `${subject}: ${l.what} (known by ${["the player", ...l.knownBy].join(", ")})`;
}

/** Whether a secret may be shown to the storyteller: someone in the scene knows it, or the player turns to whom it is about. */
function inPlay(l: Leverage, scene: Scene): boolean {
  if (l.kind === "favour") return true;
  const has = (names: string[], name: string) => names.some((n) => norm(n) === norm(name));
  return (
    has(scene.named, l.person) ||
    l.knownBy.some((n) => has(scene.present, n) || has(scene.named, n))
  );
}

function unaware(l: Leverage, scene: Scene): string {
  if (l.kind === "favour") return "";
  const names = scene.present.filter((n) => !l.knownBy.some((k) => norm(k) === norm(n)));
  return names.length ? `. NOT known by ${names.join(", ")}, who must not act on it` : "";
}

/** Open entries as the AI reads them. Ended ones are never sent. */
function lines<T extends { outcome?: string }>(list: T[], line: (d: T) => string): string {
  return list
    .filter(isOpen)
    .slice(-MAX_SENT)
    .map((d) => `- ${line(d)}`)
    .join("\n");
}

/**
 * The part of the storyteller's prompt about matters, secrets and favours.
 * Empty, and so free, when there are none. Secrets nobody in the scene knows
 * are held back, so they can't slip out. Without a scene, all are shown.
 */
export function dealingsForStory(matters: Matter[], leverage: Leverage[], scene?: Scene): string {
  const open = lines(matters, matterLine);
  const shown = scene ? leverage.filter((l) => inPlay(l, scene)) : leverage;
  const held = lines(shown, (l) => leverageLine(l) + (scene ? unaware(l, scene) : ""));
  const hidden = leverage.filter((l) => isOpen(l) && !shown.includes(l));
  const about = [...new Set(hidden.map((l) => (l.kind === "own" ? "the player" : l.person)))];
  return [
    open &&
      `OPEN MATTERS (loans, promises and schemes still running; the latest messages may already have settled one):
${open}
Compare each due date with the current in-world date. When one falls due or is overdue, bring it into the story yourself, in a way that fits the scene: the lender calls, the letter arrives, the scheme comes to a head. Ignoring one has consequences. Leave the ones that are not due yet alone unless they fit the moment. Only the player and whoever a matter is with know of it, unless the story showed otherwise.`,
    held &&
      `SECRETS AND FAVOURS:
${held}
Only the player decides to use or reveal these; never use one for them, though a suggestion may offer it. When the player does, weigh what it is worth against what they ask: the other person gives in no further than that, reacts in character and may resent it. A favour is spent once it is called in. A secret loses its hold once it is out or has been traded away. Nobody else knows a secret unless it says so here or they learn it in the story.`,
    hidden.length > 0 &&
      `The player also keeps ${hidden.length === 1 ? "a secret" : `${hidden.length} secrets`} that nobody in this scene knows, about ${about.join(", ")}. You are not told what. Nobody present knows or hints at it; if the player brings it up, go by their words.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Open entries for looking things up, without instructions. */
export function dealingsList(matters: Matter[], leverage: Leverage[]): string {
  return (
    [lines(matters, matterLine), lines(leverage, leverageLine)].filter(Boolean).join("\n") ||
    "(none)"
  );
}

/** Open entries with the ids the bookkeeper changes them by. */
export function dealingsForRecord(matters: Matter[], leverage: Leverage[]): string {
  const list = <T extends { id: string; outcome?: string }>(all: T[], line: (d: T) => string) =>
    all
      .filter(isOpen)
      .map((d) => `- ${d.id}: ${line(d)}`)
      .join("\n") || "(none)";
  return `OPEN MATTERS:
${list(matters, matterLine)}

LEVERAGE:
${list(leverage, leverageLine)}`;
}

/** Rules for the bookkeeper. A campaign from before these lists gets them filled from its record, in the same call. */
export function dealingsRules(matters: Matter[], leverage: Leverage[], summary: string): string {
  const rules = `- Matters are loans, promises, deadlines and schemes with something still to come. Money owed also stays in the debt list; the matter holds what must happen and when. Turn "in two weeks" into an in-world date.
- Leverage holds three kinds. "secret": something the player character KNOWS about someone that is not public. "own": something private about the player character that not everyone may know, such as what they confided to one person or did unseen. "favour": someone owes the player one. A secret the player character has not discovered goes only in "knows" on a card.
- "Present:" under a reply lists who witnessed that scene and the player's action just before it. Use it to fill knownBy with everyone who knows a secret, including the person it is about if they know. Leave out those who were present but could not hear. Without that line, name only those who clearly took part. When someone learns a secret later, give its id with their name in knownBy. Once it is public, give its id with that outcome.
- The content of a secret or private talk goes ONLY in leverage: not in newKeyFacts, chronicle entries, history or knows on a card, or the summary. There, write at most that they spoke in private. Leave it out of the new summary even if the previous one had it, once it is in leverage.
- Change an existing matter or leverage entry by its id. When a matter is settled, or leverage is used up or worthless, give its id with the outcome, and tell in the summary how it ended.
- Do not repeat open matters in newKeyFacts.`;
  if (matters.length || leverage.length || !summary) return rules;
  return `${rules}
- Both lists are still empty. This once, also fill them from the previous summary, the key facts and the character cards, with only what is still open.`;
}

/** The two lists in the bookkeeper's tool. */
export const dealingsTool = {
  matters: {
    type: "array",
    description:
      "ONLY matters that are new, changed or settled in this transcript. Usually few or none.",
    items: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "The id of an existing matter, such as m3. Leave out for a new one.",
        },
        what: {
          type: "string",
          description: "What must happen, one short sentence saying who does it",
        },
        who: { type: "string", description: "The other person or group" },
        due: {
          type: "string",
          description:
            "In-world date it falls due, written like currentDate. Leave out if none was set.",
        },
        outcome: {
          type: "string",
          description: "Only once settled, broken or dropped: how it ended, a few words",
        },
      },
    },
  },
  leverage: {
    type: "array",
    description:
      "ONLY secrets and favours that are new, changed or used up in this transcript. Usually few or none.",
    items: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "The id of an existing entry, such as s2. Leave out for a new one.",
        },
        kind: { type: "string", enum: ["secret", "own", "favour"] },
        person: {
          type: "string",
          description:
            'Whom the secret is about, or who owes the player; the name as on their card. Leave out for "own".',
        },
        what: {
          type: "string",
          description: "The secret, or what the favour is owed for, one short sentence",
        },
        knownBy: {
          type: "array",
          items: { type: "string" },
          description:
            "Everyone besides the player who knows the secret, by the name on their card. For an existing one, only those who newly learned it.",
        },
        outcome: {
          type: "string",
          description: "Only once used up, exposed or worthless: what came of it, a few words",
        },
      },
    },
  },
} as const;

/** The start of an action that uses a secret or favour, for the player to finish. */
export function actionUsing(l: Leverage): string {
  return l.kind === "favour"
    ? `I call in the favour ${l.person} owes me (${l.what}) and ask for `
    : `I use what I know about ${l.person} (${l.what}) to `;
}
