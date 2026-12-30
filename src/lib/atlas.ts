import { namedCard } from "./characters";
import { placeAt } from "./paintings";
import { placeKey } from "./places";
import { readPlace, type Place } from "./scene";
import type { Campaign } from "./types";

export interface Spot {
  id: string;
  name: string;
  town: string;
  kind: Place;
  /** Positions of the replies that play here. */
  visits: number[];
  /** Everyone the player met here, by the name on their card. */
  people: string[];
  x: number;
  y: number;
}

export interface Town {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Half the width and height of its land. */
  rx: number;
  ry: number;
}

export interface Atlas {
  width: number;
  height: number;
  towns: Town[];
  spots: Spot[];
  /** Ways the player went, by spot id. */
  roads: { from: string; to: string }[];
  /** Id of the spot where the story is now. */
  here?: string;
}

/** "Back room, The Blue Parrot – upstairs, Antwerp (night)" -> ["Back room", "The Blue Parrot", "Antwerp"] */
function partsOf(where: string): string[] {
  return where
    .replace(/[*_`]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .split(/[,;]/)
    .map((p) => p.split(/\s[-–—]\s|—/)[0].replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim())
    .filter((p) => placeKey(p));
}

/** The same place under a slightly different name. */
function near(a: string, b: string): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.includes(" ") && ` ${long} `.includes(` ${short} `);
}

type Story = Pick<Campaign, "messages" | "world" | "checkpoints" | "summarizedThrough" | "setup">;

/** Every place the story has been, read from what the AI already wrote. It never costs an AI call. */
export function visitedPlaces(c: Story): { spots: Omit<Spot, "x" | "y">[]; towns: { id: string; name: string }[]; route: string[] } {
  const seen = c.messages.flatMap((m, index) => {
    if (m.role !== "assistant") return [];
    const parts = partsOf(placeAt(c, index));
    return parts.length ? [{ index, parts, present: m.present ?? [] }] : [];
  });
  // Towns are what comes last. "Fish market, Antwerp" also explains "Cathedral, Antwerp, Belgium".
  const sure = new Set(seen.filter((s) => s.parts.length === 2).map((s) => placeKey(s.parts[1])));
  const ends = new Set(seen.filter((s) => s.parts.length > 1).map((s) => placeKey(s.parts.at(-1)!)));

  const towns = new Map<string, { id: string; name: string }>();
  const spots: Omit<Spot, "x" | "y">[] = [];
  const route: string[] = [];
  let town = "";
  for (const { index, parts, present } of seen) {
    let inside = parts;
    if (parts.length > 1) {
      const found = parts.findIndex((p, i) => i > 0 && sure.has(placeKey(p)));
      const at = found > 0 ? found : parts.length - 1;
      town = placeKey(parts[at]);
      if (!towns.has(town)) towns.set(town, { id: town, name: parts[at] });
      inside = parts.slice(0, at);
    } else if (ends.has(placeKey(parts[0]))) {
      town = placeKey(parts[0]);
      if (!towns.has(town)) towns.set(town, { id: town, name: parts[0] });
    } else if (!towns.has(town)) towns.set(town, { id: town, name: "" });

    const keys = inside.map(placeKey);
    const local = spots.filter((s) => s.town === town);
    const id = `${town}/${keys.join("/")}`;
    const close = local.filter((s) => near(s.id.slice(town.length + 1), keys.join("/")));
    const spot =
      local.find((s) => s.id === id) ??
      // "Kitchen" after "Kitchen, Villa Rosa" is that same kitchen.
      (keys.length === 1 ? local.filter((s) => s.id.startsWith(`${id}/`)).at(-1) : undefined) ??
      (close.length === 1 ? close[0] : undefined);
    const here = spot ?? { id, name: inside.join(", "), town, kind: readPlace(inside.join(", "), true), visits: [], people: [] };
    if (!spot) spots.push(here);
    here.visits.push(index);
    for (const n of present) {
      const name = namedCard(c.world.characters, n)?.name ?? n;
      if (!here.people.includes(name)) here.people.push(name);
    }
    if (route.at(-1) !== here.id) route.push(here.id);
  }
  // Replies from before witnesses were kept: the card may still say where someone was seen.
  for (const card of c.world.characters) {
    if (spots.some((s) => s.people.includes(card.name))) continue;
    const words = ` ${placeKeyOfAll(card.lastSeen)} `;
    const spot = spots.find((s) => words.includes(` ${placeKey(s.name)} `));
    spot?.people.push(card.name);
  }
  return { spots, towns: [...towns.values()], route };
}

const placeKeyOfAll = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Distance between neighbours, wide enough for a name under each. */
const GAP = 88;
const STRETCH = 1.45;
const GOLDEN = 2.39996;

/** The map: where each place is drawn. Distances mean nothing, but places stay where they were put. */
export function atlasOf(c: Story): Atlas {
  const { spots, towns, route } = visitedPlaces(c);
  const placed: (Town & { count: number })[] = [];
  for (const { id, name } of towns) {
    const count = spots.filter((s) => s.town === id).length;
    const r = count === 1 ? 74 : GAP * Math.sqrt(count) + 58;
    const town = { id, name, count, x: 0, y: 0, rx: r * STRETCH, ry: r + 14 };
    const from = placed.at(-1);
    if (from) {
      const start = [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 360;
      const free = (t: Town) =>
        placed.every((p) => Math.hypot((t.x - p.x) / (t.rx + p.rx + 40), (t.y - p.y) / (t.ry + p.ry + 40)) >= 1);
      search: for (let far = 1.02; ; far += 0.12)
        for (let turn = 0; turn < 360; turn += 30) {
          const angle = ((start + turn) * Math.PI) / 180;
          town.x = from.x + Math.cos(angle) * (town.rx + from.rx + 40) * far;
          town.y = from.y + Math.sin(angle) * (town.ry + from.ry + 40) * far;
          if (free(town)) break search;
        }
    }
    placed.push(town);
  }
  const left = Math.min(0, ...placed.map((t) => t.x - t.rx)) - 50;
  const top = Math.min(0, ...placed.map((t) => t.y - t.ry)) - 60;
  for (const t of placed) {
    t.x -= left;
    t.y -= top;
  }
  const drawn: Spot[] = [];
  for (const t of placed)
    spots
      .filter((s) => s.town === t.id)
      .forEach((s, i) => {
        const far = t.count === 1 ? 0 : GAP * Math.sqrt(i + 0.35);
        drawn.push({ ...s, x: t.x + Math.cos(i * GOLDEN) * far * STRETCH, y: t.y + Math.sin(i * GOLDEN) * far });
      });
  const roads = new Map<string, { from: string; to: string }>();
  for (let i = 1; i < route.length; i++) {
    const key = [route[i - 1], route[i]].sort().join("\n");
    if (!roads.has(key)) roads.set(key, { from: route[i - 1], to: route[i] });
  }
  return {
    width: Math.max(0, ...placed.map((t) => t.x + t.rx)) + 50,
    height: Math.max(0, ...placed.map((t) => t.y + t.ry)) + 60,
    towns: placed,
    spots: drawn,
    roads: [...roads.values()],
    here: route.at(-1),
  };
}
