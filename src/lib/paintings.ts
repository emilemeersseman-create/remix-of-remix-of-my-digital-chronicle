import { splitStatus } from "./status";
import type { Campaign, ChatMessage, Painting, WorldState } from "./types";

type Told = Pick<Campaign, "messages" | "world" | "checkpoints" | "summarizedThrough">;

/** The record from around a message. Later on, the newest one names another date and place. */
export function recordAt(c: Told, index: number): WorldState {
  if (index > c.summarizedThrough) return c.world;
  return c.checkpoints?.find((k) => k.summarizedThrough >= index)?.world ?? c.world;
}

const ledger = (m: ChatMessage | undefined, label: string) =>
  (m && splitStatus(m.content).status.find((s) => s.label === label)?.value) || "";

/** Where the scene of a message is, or "" when nothing says so. */
export function placeAt(c: Told, index: number): string {
  const m = c.messages[index];
  return m?.place || ledger(m, "Location") || recordAt(c, index).location;
}

const slug = (s: string, length: number) =>
  s
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, length)
    .replace(/-+$/, "");

/** What the album remembers about a scene that was just painted. */
export function paintingOf(
  c: Campaign,
  messageId: string,
  made: Pick<Painting, "faces" | "second" | "milder">,
  now = new Date(),
  id: string = crypto.randomUUID(),
): Painting {
  const at = Math.max(0, c.messages.findIndex((m) => m.id === messageId));
  const where = placeAt(c, at);
  const date = recordAt(c, at).currentDate || c.setup.era;
  // Replies in a conversation leave the ledger out, and hardly any time passes in one.
  let told = at;
  while (told > 0 && c.messages[told]?.pace === "talk" && !ledger(c.messages[told], "Time")) told--;
  const clock = ledger(c.messages[told], "Time");
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
  return {
    id,
    messageId,
    at,
    ts: now.getTime(),
    where,
    when: clock && !date.toLowerCase().includes(clock.toLowerCase()) ? `${date}, ${clock}` : date,
    file: `${[day, slug(c.title, 40), slug(where, 40), id.slice(0, 8)].filter(Boolean).join("-")}.jpg`,
    ...(made.faces && { faces: made.faces }),
    ...(made.second && { second: true }),
    ...(made.milder && { milder: made.milder }),
  };
}

export const withPainting = (c: Campaign, p: Painting): Campaign => ({
  ...c,
  paintings: [...(c.paintings ?? []), p],
});

export const withoutPainting = (c: Campaign, id: string): Campaign => ({
  ...c,
  paintings: c.paintings?.filter((p) => p.id !== id),
});

/** The newest picture of every reply. */
export const newestByMessage = (paintings: Painting[] = []): Map<string, Painting> =>
  new Map(paintings.map((p) => [p.messageId, p]));

const yearOf = (when: string) => /(?<!\d)[1-9]\d{2,3}(?!\d)/.exec(when)?.[0];
const dayOf = (when: string) =>
  when
    .replace(/(?:,|\bat\b|\baround\b)?\s*\d{1,2}[:.]\d{2}.*$/i, "")
    .replace(/,?\s*(?:(?:early|late|mid)[- ]?)?(?:morning|afternoon|evening|night|midnight|noon|dawn|dusk).*$/i, "")
    .trim() || when;

export interface Chapter {
  title: string;
  paintings: Painting[];
}

/**
 * Pictures in the order of the story, in chapters. A story that runs over
 * several years gets a chapter per year, and any other story one per day.
 */
export function chapters(paintings: Painting[]): Chapter[] {
  const sorted = [...paintings].sort((a, b) => a.at - b.at || a.ts - b.ts);
  const years = new Set(sorted.map((p) => yearOf(p.when)));
  const titleOf = (p: Painting) =>
    (years.size > 1 ? yearOf(p.when) : undefined) ?? (dayOf(p.when) || "Undated");
  const result: Chapter[] = [];
  for (const p of sorted) {
    const title = titleOf(p);
    const last = result.at(-1);
    if (last?.title === title) last.paintings.push(p);
    else result.push({ title, paintings: [p] });
  }
  return result;
}
