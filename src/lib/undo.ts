import type { Campaign, Checkpoint } from "./types";

/** The newest earlier states of the record, all kept. Corrections by the player reach these too. */
export const RECENT = 5;
/** Older states are kept once per this many messages, so a "what if" can start from any point. */
const SPACING = 20;

function thinOut(all: Checkpoint[]): Checkpoint[] {
  const older: Checkpoint[] = [];
  for (const k of all.slice(0, -RECENT)) {
    const last = older.at(-1);
    if (!last || k.summarizedThrough - last.summarizedThrough >= SPACING) older.push(k);
  }
  return [...older, ...all.slice(-RECENT)];
}

/** Remember the record as it is now, just before new messages are folded into it. */
export function withCheckpoint(c: Campaign): Campaign {
  const now: Checkpoint = {
    summary: c.summary,
    summarizedThrough: c.summarizedThrough,
    charactersThrough: c.charactersThrough,
    world: c.world,
  };
  return { ...c, checkpoints: thinOut([...(c.checkpoints ?? []), now]) };
}

function findLast<T>(list: T[], test: (item: T) => boolean): number {
  let i = list.length - 1;
  while (i >= 0 && !test(list[i])) i--;
  return i;
}

/** Only the first `length` messages, without the rulings given in the others. The record is not touched. */
export function withoutMessages(c: Campaign, length: number): Campaign {
  const removed = new Set(c.messages.slice(length).map((m) => m.id));
  return {
    ...c,
    messages: c.messages.slice(0, length),
    rulings: c.rulings?.filter((r) => !r.messageId || !removed.has(r.messageId)),
  };
}

/**
 * The campaign as it was with only its first `length` messages. If the record
 * already covers a later message, the record goes back too, so undone events
 * and money are really gone. Null when that earlier record is not kept.
 */
export function rewind(c: Campaign, length: number): Campaign | null {
  if (length < 0 || length >= c.messages.length) return null;
  const next: Campaign = {
    ...withoutMessages(c, length),
    corrections: c.corrections?.map((k) => ({ ...k, at: Math.min(k.at, length) })),
  };
  if (c.summarizedThrough < length) return next;
  const checkpoints = c.checkpoints ?? [];
  const i = findLast(checkpoints, (k) => k.summarizedThrough < length);
  if (i === -1) return null;
  const back = { ...next, ...checkpoints[i], checkpoints: checkpoints.slice(0, i) };
  // Later corrections never reached an older record, and could tell it what is yet to happen.
  if (i < checkpoints.length - RECENT) back.corrections = c.corrections?.filter((k) => k.at <= length);
  return back;
}

/** Where the newest action sits in the messages, or -1 before the first action. */
export function lastActionIndex(c: Campaign): number {
  return findLast(c.messages, (m) => m.role === "user");
}

/** Take back the newest action together with its reply. */
export function undoLastAction(c: Campaign): Campaign | null {
  const i = lastActionIndex(c);
  return i === -1 ? null : rewind(c, i);
}

/** The campaign without its newest reply, ready for a new one. Unchanged if the action was never answered. */
export function withoutLastReply(c: Campaign): Campaign | null {
  if (c.messages.at(-1)?.role !== "assistant") return c;
  return rewind(c, c.messages.length - 1);
}
