import type { Campaign, ChatMessage } from "./types";

/** Recent messages always sent to the AI word for word. */
export const KEEP_RECENT = 12;
/** Fold messages into the record once this many are waiting (two player turns). */
export const RECORD_EVERY = 4;

type Memory = Pick<Campaign, "messages" | "summarizedThrough">;

/** Messages not yet folded into the summary and world state. */
export function unrecordedMessages({ messages, summarizedThrough }: Memory): ChatMessage[] {
  return messages.slice(summarizedThrough + 1);
}

/**
 * Messages the AI should see word for word. Always includes every unrecorded
 * message, so nothing can be missing from both the record and the prompt.
 */
export function promptMessages({ messages, summarizedThrough }: Memory): ChatMessage[] {
  return messages.slice(Math.max(0, Math.min(summarizedThrough + 1, messages.length - KEEP_RECENT)));
}

/** The opening scene is recorded at once so the ledger starts out filled in. */
export function shouldRecord(memory: Memory): boolean {
  const waiting = unrecordedMessages(memory).length;
  return waiting >= RECORD_EVERY || (memory.summarizedThrough < 0 && waiting > 0);
}

/** Older messages read per call when filling in cards for an existing campaign. */
export const FILL_BATCH = 150;

/**
 * The next messages to read for character cards: those already folded into the
 * summary before cards existed. Null once the cards have caught up.
 */
export function nextCardBatch(c: Pick<Campaign, "messages" | "summarizedThrough" | "charactersThrough">) {
  const from = (c.charactersThrough ?? -1) + 1;
  if (from > c.summarizedThrough) return null;
  const through = Math.min(from + FILL_BATCH - 1, c.summarizedThrough);
  return { messages: c.messages.slice(from, through + 1), through };
}
