import { weight } from "./scene-pace";
import type { Campaign, ChatMessage } from "./types";

/** Messages sent to the AI word for word from before the first unrecorded one. */
export const KEEP_BEFORE = 8;
/** Fold messages into the record once this many are waiting (four player turns). A conversation counts half. */
export const RECORD_EVERY = 8;

type Memory = Pick<Campaign, "messages" | "summarizedThrough">;

/** Messages not yet folded into the summary and world state. */
export function unrecordedMessages({ messages, summarizedThrough }: Memory): ChatMessage[] {
  return messages.slice(summarizedThrough + 1);
}

/**
 * Messages the AI should see word for word. Always includes every unrecorded
 * message, so nothing can be missing from both the record and the prompt. The
 * first one only changes when the record does, so the AI service can reuse the
 * earlier part of the prompt at a lower price.
 */
export function promptMessages({ messages, summarizedThrough }: Memory): ChatMessage[] {
  return messages.slice(Math.max(0, summarizedThrough + 1 - KEEP_BEFORE));
}

/** The opening scene is recorded at once so the ledger starts out filled in. */
export function shouldRecord(memory: Memory): boolean {
  const waiting = weight(unrecordedMessages(memory));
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
