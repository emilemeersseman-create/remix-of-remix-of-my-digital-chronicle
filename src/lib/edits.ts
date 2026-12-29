import { RECENT } from "./undo";
import type { Campaign, WorldState } from "./types";

type ListKey = {
  [K in keyof WorldState]: WorldState[K] extends unknown[] ? K : never;
}[keyof WorldState];
type FieldKey = Exclude<keyof WorldState, ListKey>;

/** One change the player makes to what the AI remembers. */
export type Edit =
  | { kind: "field"; key: FieldKey; label: string; old: string; next: string }
  | { kind: "item"; key: ListKey; label: string; old?: unknown; next?: unknown }
  | { kind: "summary"; old: string; next: string };

/** Corrections older than this many messages no longer meet a message that contradicts them. */
const CORRECTION_LIFE = 60;

/** What tells the items of a list apart, for lists whose items have parts that change. */
const IDENTITY: Partial<Record<ListKey, string>> = { characters: "name", matters: "id", leverage: "id" };
type Item = Record<string, unknown>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function editWorld(world: WorldState, edit: Edit): WorldState {
  if (edit.kind === "summary") return world;
  if (edit.kind === "field")
    return world[edit.key] === edit.old ? { ...world, [edit.key]: edit.next } : world;

  const items = world[edit.key] as unknown[];
  if (edit.old === undefined) return { ...world, [edit.key]: [...items, edit.next] };
  const identity = IDENTITY[edit.key];
  const i = items.findIndex((item) =>
    identity ? (item as Item)[identity] === (edit.old as Item)[identity] : same(item, edit.old),
  );
  if (i === -1) return world;
  const list = [...items];
  if (edit.next === undefined) list.splice(i, 1);
  // An older version of an item keeps its own values where the player changed nothing.
  else if (identity)
    list[i] = { ...(items[i] as Item), ...changed(edit.old as object, edit.next as object) };
  else list[i] = edit.next;
  return { ...world, [edit.key]: list };
}

function changed(old: object, next: object): Record<string, unknown> {
  const before = old as Record<string, unknown>;
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(before[k], v)));
}

function words(value: unknown): string {
  if (typeof value === "string") return `"${value}"`;
  if (Array.isArray(value)) return value.length ? value.map(words).join(", ") : "(nothing)";
  return Object.entries(value as object)
    .filter(([k, v]) => k !== "id" && v !== undefined && v !== "")
    .map(([k, v]) => `${k} ${words(v)}`)
    .join(", ");
}

/** The change in words, for the AI. */
export function describeEdit(edit: Edit): string {
  if (edit.kind === "summary")
    return "The player rewrote the story summary. Trust it over older messages.";
  if (edit.kind === "field") return `${edit.label} is "${edit.next}", not "${edit.old}".`;
  if (edit.next === undefined) return `Not true, removed from ${edit.label}: ${words(edit.old)}.`;
  if (edit.old === undefined) return `Added to ${edit.label}: ${words(edit.next)}.`;
  if (edit.key === "characters")
    return `About ${(edit.old as Item).name}, this is now true: ${words(changed(edit.old as object, edit.next as object))}.`;
  return `${edit.label}: ${words(edit.next)}, not ${words(edit.old)}.`;
}

/**
 * Change what the AI remembers. The newest earlier records change too, so a
 * correction survives an undo.
 */
export function applyEdit(c: Campaign, edit: Edit): Campaign {
  const at = c.messages.length;
  const fix = <T extends { world: WorldState; summary: string }>(record: T): T => ({
    ...record,
    world: editWorld(record.world, edit),
    summary: edit.kind === "summary" && record.summary === edit.old ? edit.next : record.summary,
  });
  return {
    ...fix(c),
    // Older records stay as they were: what the player adds now may not have happened yet there.
    checkpoints: c.checkpoints?.map((k, i, all) => (i < all.length - RECENT ? k : fix(k))),
    corrections: [
      ...(c.corrections ?? []).filter((k) => k.at > at - CORRECTION_LIFE),
      { text: describeEdit(edit), at },
    ],
  };
}

/** Corrections that messages from `firstIndex` onward could still contradict. */
export function correctionsSince(c: Campaign, firstIndex: number): string[] {
  return (c.corrections ?? []).filter((k) => k.at > firstIndex).map((k) => k.text);
}

/** Take things out of the record that a ruling of the player removed from the story. */
export function forget(world: WorldState, raw: unknown): WorldState {
  const gone = new Set(
    (Array.isArray(raw) ? raw : [])
      .filter((s): s is string => typeof s === "string")
      .map((s) => s.trim()),
  );
  if (gone.size === 0) return world;
  return {
    ...world,
    characters: world.characters.filter((c) => !gone.has(c.name)),
    relationships: world.relationships.filter((r) => !gone.has(r.label)),
    keyFacts: world.keyFacts.filter((f) => !gone.has(f.trim())),
    matters: world.matters.filter((m) => !gone.has(m.id)),
    leverage: world.leverage.filter((l) => !gone.has(l.id)),
  };
}
