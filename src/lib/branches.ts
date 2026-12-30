import { emptyWorld, type Campaign } from "./types";
import { rewind, withoutMessages } from "./undo";

/** Rough size of one normal turn, in characters sent to the AI. */
const TURN_CHARS = 36_000;

/** The campaign as it was with its first `length` messages, and whether the AI must read that part again. */
function campaignAt(c: Campaign, length: number): { at: Campaign; reread: boolean } {
  if (length >= c.messages.length) return { at: c, reread: false };
  const kept = rewind(c, length);
  if (kept) return { at: kept, reread: false };
  // No record from this early is kept. Starting from a blank one makes the AI
  // read the messages again with the next action, so nothing later leaks in.
  return {
    at: {
      ...withoutMessages(c, length),
      summary: "",
      summarizedThrough: -1,
      charactersThrough: undefined,
      world: c.origin ?? emptyWorld(),
      corrections: c.corrections?.filter((k) => k.at <= length),
      checkpoints: undefined,
    },
    reread: true,
  };
}

/** Normal turns that rereading the story up to here costs, once. 0 when it is free. */
export function rereadCost(c: Campaign, length: number): number {
  if (!campaignAt(c, length).reread) return 0;
  const chars = c.messages.slice(0, length).reduce((n, m) => n + m.content.length, 0);
  // Read once by the storyteller and once by the bookkeeper.
  return Math.max(1, Math.round((2 * chars) / TURN_CHARS));
}

/** A new campaign that shares the story up to and including one message. The original is left alone. */
export function branch(c: Campaign, messageId: string, title: string): Campaign | null {
  const length = c.messages.findIndex((m) => m.id === messageId) + 1;
  if (length === 0) return null;
  const { at } = campaignAt(c, length);
  return {
    ...at,
    id: crypto.randomUUID(),
    title: title.trim() || branchTitle(c, []),
    createdAt: Date.now(),
    // Questions asked later could give away what happens in the original.
    asides: length < c.messages.length ? undefined : c.asides,
    // The other pictures may show what is yet to happen.
    ...(c.paintings && { paintings: c.paintings.filter((p) => at.messages.some((m) => m.id === p.messageId)) }),
    branch: { from: c.id, at: length },
  };
}

export function branchTitle(c: Campaign, all: Campaign[]): string {
  const base = c.title.replace(/ \(what if \d+\)$/, "");
  const taken = new Set(all.map((x) => x.title));
  let n = 1;
  while (taken.has(`${base} (what if ${n})`)) n++;
  return `${base} (what if ${n})`;
}

/** Campaigns with every branch below the one it came from. The tree of the newest campaign goes first. */
export function asTree(list: Campaign[]): { campaign: Campaign; depth: number }[] {
  const byId = new Map(list.map((c) => [c.id, c]));
  const done = new Set<string>();
  const rows: { campaign: Campaign; depth: number }[] = [];
  const add = (campaign: Campaign, depth: number) => {
    if (done.has(campaign.id)) return;
    done.add(campaign.id);
    rows.push({ campaign, depth });
    for (const child of list) if (child.branch?.from === campaign.id) add(child, depth + 1);
  };
  for (const c of list) {
    let root = c;
    const seen = new Set<string>();
    while (root.branch && byId.has(root.branch.from) && !seen.has(root.id)) {
      seen.add(root.id);
      root = byId.get(root.branch.from)!;
    }
    add(root, 0);
  }
  return rows;
}
