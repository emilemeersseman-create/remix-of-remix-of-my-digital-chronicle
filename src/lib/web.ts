import { fullCard, namedCard, namedIn } from "./characters";
import { isOpen } from "./dealings";
import { moodOf, type Mood } from "./mood";
import type { Campaign, Character, Tie, TieKind } from "./types";

export interface Bond {
  from: string;
  to: string;
  kind: TieKind;
  what: string;
  /** The bond as kept on the card of `from`. Missing when it was read from the words on a card. */
  tie?: Tie;
}

export interface Person {
  card: Character;
  mood: Mood | null;
  /** What runs between them and the player: kinship, open matters, favours and secrets. */
  withYou: string[];
}

export interface Web {
  people: Person[];
  bonds: Bond[];
}

const PLAYER = /\b(?:you|your|yours|player(?:'s)?|jij|jou|jouw)\b/i;

/** The part of "son of Marta, married to Lena" that names someone. */
const clauses = (text: string) => text.split(/[,;.]\s+/).filter((s) => s.trim());

/** Everyone, and what binds them. Read from the record, so it costs nothing. */
export function webOf({ world }: Pick<Campaign, "world">): Web {
  const cards = world.characters;
  const nameOf = (name: string) => namedCard(cards, name)?.name;
  const bonds: Bond[] = [];
  const kin = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join("\n");

  for (const card of cards)
    for (const tie of card.ties ?? []) {
      const to = nameOf(tie.to);
      if (!to || to === card.name) continue;
      if (tie.kind === "family") {
        if (kin.has(pair(card.name, to))) continue;
        kin.add(pair(card.name, to));
      }
      bonds.push({ from: card.name, to, kind: tie.kind, what: tie.what, tie });
    }
  for (const card of cards)
    for (const clause of clauses(card.family ?? ""))
      for (const i of namedIn(cards, clause)) {
        const to = cards[i].name;
        if (to === card.name || kin.has(pair(card.name, to))) continue;
        kin.add(pair(card.name, to));
        bonds.push({ from: card.name, to, kind: "family", what: clause.trim() });
      }

  const people = cards.map((card): Person => {
    const is = (name: string) => nameOf(name) === card.name;
    return {
      card,
      mood: moodOf(card.standing),
      withYou: [
        ...clauses(card.family ?? "").filter((s) => PLAYER.test(s)).map((s) => `Family: ${s.trim()}`),
        ...world.matters.filter((m) => isOpen(m) && is(m.who)).map((m) => `Still open: ${m.what}${m.due && `, due ${m.due}`}`),
        ...world.leverage
          .filter((l) => isOpen(l) && is(l.person))
          .map((l) => `${l.kind === "favour" ? "Owes you a favour" : "You know a secret"}: ${l.what}`),
      ],
    };
  });
  return { people, bonds };
}

/** Whom to show when there are too many: those with bonds, and whoever the story met last. */
export function mostImportant({ people, bonds }: Web, count: number): Web {
  if (people.length <= count) return { people, bonds };
  const links = new Map<string, number>();
  for (const b of bonds) for (const n of [b.from, b.to]) links.set(n, (links.get(n) ?? 0) + 1);
  const score = (p: Person, i: number) =>
    Math.min(4, (links.get(p.card.name) ?? 0) + p.withYou.length) * 5 + (i / people.length) * 20 - (p.card.died ? 8 : 0);
  const kept = new Set(
    people
      .map((p, i) => ({ name: p.card.name, score: score(p, i) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map((p) => p.name),
  );
  return {
    people: people.filter((p) => kept.has(p.card.name)),
    bonds: bonds.filter((b) => kept.has(b.from) && kept.has(b.to)),
  };
}

/** How far from the player someone stands, by how they feel. */
const DISTANCE: Record<Mood, number> = { love: 150, warm: 200, neutral: 260, wary: 300, afraid: 320, hostile: 350 };
/** Room for a face with a name under it. */
const WIDE = 132;
const HIGH = 122;
/** Room beside a line between two people. */
const CLEAR = 85;

export interface Spread {
  width: number;
  height: number;
  you: { x: number; y: number };
  at: Map<string, { x: number; y: number }>;
}

/** Places for everyone, with the player in the middle. The same people always end up in the same places. */
export function spread({ people, bonds }: Web): Spread {
  const n = people.length;
  const nodes = [{ x: 0, y: 0 }, ...people.map((p, i) => {
    const angle = i * 2.39996;
    const far = DISTANCE[p.mood ?? "neutral"] + 6 * n;
    return { x: Math.cos(angle) * far * 1.2, y: Math.sin(angle) * far };
  })];
  const index = new Map(people.map((p, i) => [p.card.name, i + 1]));
  const links = bonds.map((b) => [index.get(b.from)!, index.get(b.to)!] as const);
  const ROUNDS = 260;
  for (let round = 0; round < ROUNDS; round++) {
    const step = 1 - round / ROUNDS;
    const push = nodes.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x || 0.1;
        const dy = nodes[j].y - nodes[i].y || 0.1;
        const force = 9000 / (dx * dx + dy * dy + 100);
        const d = Math.hypot(dx, dy);
        push[i].x -= (dx / d) * force;
        push[i].y -= (dy / d) * force;
        push[j].x += (dx / d) * force;
        push[j].y += (dy / d) * force;
      }
    const pull = (i: number, j: number, length: number, strength: number) => {
      const dx = nodes[j].x - nodes[i].x;
      const dy = nodes[j].y - nodes[i].y;
      const d = Math.hypot(dx, dy) || 1;
      const force = (d - length) * strength;
      push[i].x += (dx / d) * force;
      push[i].y += (dy / d) * force;
      push[j].x -= (dx / d) * force;
      push[j].y -= (dy / d) * force;
    };
    people.forEach((p, i) => pull(0, i + 1, DISTANCE[p.mood ?? "neutral"] + 5 * n, 0.03));
    for (const [a, b] of links) pull(a, b, 175, 0.09);
    // Nobody sits on a line between two others, or it would seem to be about them.
    for (const [a, b] of links)
      for (let i = 1; i < nodes.length; i++) {
        if (i === a || i === b) continue;
        const dx = nodes[b].x - nodes[a].x;
        const dy = nodes[b].y - nodes[a].y;
        const long = dx * dx + dy * dy || 1;
        const along = ((nodes[i].x - nodes[a].x) * dx + (nodes[i].y - nodes[a].y) * dy) / long;
        if (along < 0 || along > 1) continue;
        const ax = nodes[i].x - nodes[a].x - along * dx;
        const ay = nodes[i].y - nodes[a].y - along * dy;
        const d = Math.hypot(ax, ay) || 0.1;
        if (d > CLEAR) continue;
        push[i].x += (ax / d) * (CLEAR - d) * 0.35;
        push[i].y += (ay / d) * (CLEAR - d) * 0.35;
      }
    for (let i = 1; i < nodes.length; i++) {
      nodes[i].x += push[i].x * step;
      nodes[i].y += push[i].y * step;
    }
  }
  // Last, so that no two faces or names overlap.
  for (let round = 0; round < 200; round++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const overX = WIDE - Math.abs(dx);
        const overY = HIGH - Math.abs(dy);
        if (overX <= 0.5 || overY <= 0.5) continue;
        moved = true;
        const axis = overX < overY ? "x" : "y";
        const over = Math.min(overX, overY) * ((axis === "x" ? dx : dy) < 0 ? -1 : 1);
        if (i === 0) nodes[j][axis] += over;
        else {
          nodes[i][axis] -= over / 2;
          nodes[j][axis] += over / 2;
        }
      }
    if (!moved) break;
  }
  const left = Math.min(...nodes.map((p) => p.x)) - WIDE * 0.7;
  const top = Math.min(...nodes.map((p) => p.y)) - HIGH * 0.6;
  const move = (p: { x: number; y: number }) => ({ x: p.x - left, y: p.y - top });
  return {
    width: Math.max(...nodes.map((p) => p.x)) - left + WIDE * 0.7,
    height: Math.max(...nodes.map((p) => p.y)) - top + HIGH * 0.8,
    you: move(nodes[0]),
    at: new Map(people.map((p, i) => [p.card.name, move(nodes[i + 1])])),
  };
}

/** The cards as text for finding bonds, without what is secret. */
export function cardsForTies(cards: Character[]): string {
  let text = "";
  for (const card of [...cards].reverse()) {
    const next = `${fullCard(card, false)}\n\n`;
    if (text.length + next.length > 58_000) break;
    text += next;
  }
  return text;
}
