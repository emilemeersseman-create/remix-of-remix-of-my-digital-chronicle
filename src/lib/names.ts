/**
 * Left alone, the AI gives new people the same few names in every campaign.
 * Letters drawn by the app push it somewhere else each time, without an extra AI call.
 */

/** Names the AI falls back on. */
const OVERUSED =
  "Sal, Vane, Vance, Thorne, Elias, Elara, Lyra, Silas, Marcus, Sarah, Elena, Lena, Chen, Lotte, Lars";

// Letters that lead back to those names (S, V, L, E) are left out, and so are rare ones.
const LETTERS = "ABCDFGHIJKMNOPRTW";

function draw(count: number, random: () => number): string {
  const left = [...LETTERS];
  return Array.from({ length: count }, () => left.splice(Math.floor(random() * left.length), 1)[0]).join(", ");
}

/** How to name people who are new. Different every time it is asked for. */
export function namingNote(random: () => number = Math.random): string {
  return `NEW NAMES: when someone new needs a name, take one that people of that place, period, class and age really had, and not the first that comes to mind. Let first names start with one of ${draw(5, random)} and family names with one of ${draw(5, random)}. Do not use ${OVERUSED}, or a name close to one already in the story. This is only for people you invent: real historical people, names the player chose and everyone already named keep theirs.`;
}
