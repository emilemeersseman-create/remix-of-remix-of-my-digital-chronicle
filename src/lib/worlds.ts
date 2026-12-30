import { mergeCharacters, namedCard } from "./characters";
import { isOpen } from "./dealings";
import { nextCardBatch } from "./memory";
import { contentForAI } from "./picture-notes";
import { splitSuggestions } from "./suggestions";
import { withWitnesses } from "./witnesses";
import { emptyForm, type CampaignForm } from "./new-campaign";
import { emptyWorld, type Campaign, type Character, type Leverage, type Matter, type WorldState } from "./types";

/** Lists that only one of the two apps keeps. */
interface Extra {
  chronicle?: string[];
  generations?: { name: string; relation: string; bornYear: string; diedYear?: string; notes: string }[];
}

const norm = (s: string) => s.trim().toLowerCase();

/** The name of the character played so far, as far as it can be told. */
export function guessName(c: Campaign): string {
  const lineage = (c.world as WorldState & Extra).generations?.at(-1)?.name;
  if (lineage) return lineage;
  const name = /^\p{Lu}[\p{L}'’.-]*(?: (?:(?:de|di|da|du|del|van|von|der|den|la|le|bin|ibn|of|the)\s|)*(?:de'|d'|\p{Lu})[\p{L}'’.-]*)*/u.exec(c.setup.persona.trim())?.[0] ?? "";
  return /^(an?|the|i|i'm|my|you|your|young|old|once|former|one)\b/i.test(name) ? "" : name.replace(/[.,]+$/, "");
}

/** The people in a campaign the player can go on as. */
export const playable = (c: Campaign): Character[] => c.world.characters.filter((p) => !p.died).reverse();

/** Text about "the player" from the earlier campaign, now that this is somebody else. */
function reword(text: string, oldName: string): string {
  return text.replace(/\bthe player(?: character)?\b/gi, () => oldName).replace(/\bPlayer\b/g, () => oldName);
}

/** What is on someone's card, as the start of a description of the player's own character. */
function personaFrom(card: Character, oldName: string): string {
  const say = (label: string, value?: string) => value && `${label}: ${value}`;
  return [
    `${card.name}${card.who ? `, ${card.who}` : ""}`,
    card.look,
    say("Nature", card.nature),
    say("Family", card.family),
    say("Born", card.born),
    say("Wants", card.wants),
    say(`Towards ${oldName}`, card.standing),
    say(`Past with ${oldName}`, card.history.slice(-6).join(" ")),
    say("Knows", card.knows.join(" ")),
  ]
    .filter((s): s is string => !!s)
    .map((s) => reword(s.replace(/[\s.]+$/, ""), oldName))
    .join(". ");
}

/** The form for a new campaign in the world of `c`, played as someone with a card there or as someone new. */
export function formInWorld(c: Campaign, playAs: string, oldName = guessName(c)): CampaignForm {
  const card = playAs ? namedCard(c.world.characters, playAs) : undefined;
  const rulings = new Set((c.rulings ?? []).map((r) => r.text));
  return {
    ...emptyForm(),
    persona: card ? personaFrom(card, oldName || UNNAMED) : "",
    era: c.world.currentDate || c.setup.era,
    setting: c.setup.setting,
    tone: c.setup.tone,
    pace: c.setup.pace,
    rules: (c.form?.rules ?? []).filter((r) => rulings.has(r.trim())),
    from: { id: c.id, playAs: card?.name ?? "", oldName },
  };
}

const UNNAMED = "the former main character";

/** What the new character already knows or owes, out of what the old one kept. Everything else stays behind. */
function inherited(c: Campaign, playAs: string, oldName: string): Pick<WorldState, "matters" | "leverage"> {
  if (!playAs) return { matters: [], leverage: [] };
  const is = (name: string) => norm(name) === norm(playAs);
  const matters: Matter[] = [];
  const leverage: Leverage[] = [];
  for (const m of c.world.matters.filter(isOpen))
    if (is(m.who)) matters.push({ id: `m${matters.length + 1}`, what: reword(m.what, oldName), who: oldName, due: m.due });
  for (const l of c.world.leverage.filter(isOpen)) {
    const what = reword(l.what, oldName);
    if (l.kind === "favour") {
      if (is(l.person)) matters.push({ id: `m${matters.length + 1}`, what: `${playAs} owes ${oldName} a favour: ${what}`, who: oldName, due: "" });
      continue;
    }
    if (!l.knownBy.some(is)) continue;
    const own = l.kind === "secret" && is(l.person);
    leverage.push({
      id: `s${leverage.length + 1}`,
      kind: own ? "own" : "secret",
      person: own ? "" : l.kind === "own" ? oldName : l.person,
      what,
      knownBy: [...l.knownBy.filter((n) => !is(n)), oldName],
    });
  }
  return { matters, leverage };
}

/**
 * The world of `c` as someone else finds it. People, events and facts stay; the
 * old character becomes one of the people, and takes their money and secrets along.
 */
export function worldFor(c: Campaign, playAs: string, givenName: string): { world: WorldState; past: string } {
  const oldName = givenName.trim() || UNNAMED;
  const say = (text: string) => reword(text, oldName);
  const old = c.world as WorldState & Extra;

  const others = old.characters
    .filter((p) => norm(p.name) !== norm(playAs))
    .map((p): Character => {
      const standing = p.standing && `towards ${oldName}: ${say(p.standing)}`;
      return {
        ...p,
        who: say(p.who),
        look: say(p.look),
        nature: p.nature && say(p.nature),
        wants: say(p.wants),
        family: p.family && say(p.family),
        ...(p.ties && { ties: p.ties.map((t) => ({ ...t, what: say(t.what) })) }),
        lastSeen: say(p.lastSeen),
        knows: p.knows.map(say),
        standing,
        history: p.history.map((h) => `(with ${oldName}) ${say(h)}`),
      };
    });
  const running = old.matters.filter((m) => isOpen(m) && norm(m.who) !== norm(playAs));
  const characters = mergeCharacters(others, [
    {
      name: oldName,
      who: say(c.setup.persona) || "the main character of the earlier story",
      wants: running.map((m) => `Still open: ${say(m.what)}${m.who ? ` (with ${m.who})` : ""}${m.due ? `, due ${m.due}` : ""}`).join("; "),
      lastSeen: [old.location, old.currentDate].filter(Boolean).join(", "),
    },
  ]);

  // Notes from Ask that the player added say what is true in this world. House rules are chosen again in the form.
  const rules = new Set((c.form?.rules ?? []).map((r) => r.trim()));
  const added = (c.rulings ?? []).filter((r) => !r.messageId && !rules.has(r.text)).map((r) => r.text);
  const lineage = (old.generations ?? []).map(
    (g) => `${g.name} (${g.relation}, ${g.bornYear}${g.diedYear ? `–${g.diedYear}` : ""}): ${g.notes}`,
  );

  const world: WorldState & Extra = {
    ...emptyWorld(),
    ...inherited(c, playAs, oldName),
    currency: old.currency,
    characters,
    relationships: old.relationships.map((r) => ({ ...r, value: `towards ${oldName}: ${say(r.value)}`, note: r.note && say(r.note) })),
    keyFacts: [...old.keyFacts, ...lineage, ...added].map(say),
    ...(old.chronicle && { chronicle: old.chronicle.map(say) }),
  };
  const past = [
    `This campaign goes on in the world of an earlier one. There the player played ${oldName}, who is now an ordinary character of yours. ${playAs ? `Now the player plays ${playAs}: never have ${playAs} act by themselves.` : "Now the player plays someone new, whom the others do not know unless the setup says so."}
In the text below, and in everything on record from before (key facts, cards, chronicle entries, matters and secrets), "you" and "I" mean ${oldName}. All of it happened, but the player's new character knows only what they saw, were told or is public. ${oldName}'s money and belongings are not the player's.`,
    say(c.summary),
  ]
    .filter(Boolean)
    .join("\n\n");
  return { world, past };
}

type People = Pick<WorldState, "characters" | "relationships">;
type Line = { role: "user" | "assistant" | "system"; content: string };
interface Calls {
  fill: (data: People & { setup: Campaign["setup"]; messages: Line[] }) => Promise<People>;
  record: (data: {
    setup: Campaign["setup"];
    previousSummary: string;
    world: WorldState;
    messagesToCompress: Line[];
    rulings: string[];
    corrections: string[];
  }) => Promise<{ world: WorldState; summary: string }>;
}

/** Whether the latest messages are still missing from the record, so that reading them costs a call. */
export const isBehind = (c: Campaign): boolean => c.messages.length > c.summarizedThrough + 1 || !!nextCardBatch(c);

/** A copy of the campaign whose record covers every message, so its latest events come along. */
export async function caughtUp(c: Campaign, calls: Calls): Promise<Campaign> {
  let next = c;
  const line = (m: Campaign["messages"][number]): Line => ({ role: m.role, content: withWitnesses(splitSuggestions(contentForAI(m)).story, m) });
  for (let batch = nextCardBatch(next); batch; batch = nextCardBatch(next)) {
    const people = await calls.fill({
      setup: next.setup,
      characters: next.world.characters,
      relationships: next.world.relationships,
      messages: batch.messages.map(line),
    });
    next = { ...next, world: { ...next.world, ...people }, charactersThrough: batch.through };
  }
  const waiting = next.messages.slice(next.summarizedThrough + 1);
  if (waiting.length === 0) return next;
  const { world, summary } = await calls.record({
    setup: next.setup,
    previousSummary: next.summary,
    world: next.world,
    messagesToCompress: waiting.map(line),
    rulings: (next.rulings ?? []).map((r) => r.text),
    corrections: (next.corrections ?? []).filter((k) => k.at > next.summarizedThrough + 1).map((k) => k.text),
  });
  const through = next.messages.length - 1;
  return { ...next, world, summary, summarizedThrough: through, charactersThrough: through };
}
