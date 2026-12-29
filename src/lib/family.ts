import type { Campaign, GenerationEntry } from "./types";

export interface Ancestor extends GenerationEntry {
  years: string;
  /** Whom the player is now. */
  now: boolean;
}

/** The first year in a text such as "spring 1801", as a number. */
const year = (text: string): number => Number(/(?<!\d)\d{3,4}(?!\d)/.exec(text)?.[0] ?? NaN);

/** Everyone the player has been, oldest first. Entries without a clear year keep their place. */
export function lineOf({ world }: Pick<Campaign, "world">): Ancestor[] {
  const line = [...world.generations];
  if (line.every((g) => !Number.isNaN(year(g.bornYear))))
    line.sort((a, b) => year(a.bornYear) - year(b.bornYear));
  // The story goes on with whoever was written down last and has not died.
  const now = world.generations.filter((g) => !g.diedYear).at(-1);
  return line.map((g) => ({
    ...g,
    years: g.diedYear ? `${g.bornYear} to ${g.diedYear}` : g.bornYear ? `Born ${g.bornYear}` : "",
    now: g === now,
  }));
}
