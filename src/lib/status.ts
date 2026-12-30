import { splitSuggestions } from "./suggestions";
import type { ChatMessage } from "./types";

/** One line of the ledger the AI writes under every reply. */
export interface StatusLine {
  label: string;
  value: string;
}

const LABELS = "Location|Time|Funds|Stress|Inventory|Reputation";
const HEADING = /^[\s*_#>]*Ledger\b[^\n:]*:?[\s*_]*$/i;
const FIRST = new RegExp(`^\\s*(?:[-*•]\\s+)?(?:\\*\\*)?(?:${LABELS})(?:\\*\\*)?\\s*:`, "i");
const RUN_ON = new RegExp(
  `(?<=[^\\s*•|·-])[ \\t]+(?:[-•|·][ \\t]+)?(?=\\*\\*(?:${LABELS}):?\\*\\*)`,
  "g",
);
const LINE = /^\s*(?:[-*•]\s+)?(?:\*\*([^*:]+?):?\*\*\s*:?|([A-Z][\w ()]{0,40}):)\s*(.*)$/;
const RULE = /^\s*-{3,}\s*$/;

const plain = (text: string) => text.replace(/\*+/g, "").trim();

/**
 * Take the ledger out of a reply. It is shown beside the story instead. The
 * saved reply keeps it, because the AI continues from its earlier numbers.
 */
export function splitStatus(content: string): { story: string; status: StatusLine[] } {
  const { story: text } = splitSuggestions(content);
  const lines = text.split(/\r?\n/);
  const headings = lines.map((l) => HEADING.test(l));
  let start = headings.lastIndexOf(true);
  let first = start + 1;
  if (start === -1) {
    // Without a heading, only a block of two or more known labels counts.
    start = lines.findIndex((l, i) => {
      if (!FIRST.test(l)) return false;
      const rest = lines.slice(i).join("\n").replace(RUN_ON, "\n").split("\n");
      return rest.filter((r) => FIRST.test(r)).length > 1;
    });
    if (start === -1) return { story: text, status: [] };
    first = start;
  }
  const rule = lines.findIndex((l, i) => i > first && RULE.test(l));
  const end = rule === -1 ? lines.length : rule;

  const status: StatusLine[] = [];
  for (const line of lines.slice(first, end).join("\n").replace(RUN_ON, "\n").split("\n")) {
    if (!line.trim() || RULE.test(line)) continue;
    // An indented line belongs to the one above it, such as the items under Expenses.
    const found = /^\s{2,}/.test(line) && status.length > 0 ? null : LINE.exec(line);
    const last = status.at(-1);
    if (found) status.push({ label: plain(found[1] ?? found[2]), value: plain(found[3]) });
    else if (last)
      last.value = [last.value, plain(line.replace(/^\s*[-*•]\s+/, ""))].filter(Boolean).join("\n");
  }
  if (status.length === 0) return { story: text, status };

  const before = lines
    .slice(0, start)
    .join("\n")
    .trimEnd()
    .replace(/\n\s*-{3,}$/, "");
  const after = lines.slice(end + 1).join("\n");
  return { story: [before.trim(), after.trim()].filter(Boolean).join("\n\n"), status };
}

/**
 * The ledger for the storyteller to continue from, when none of the messages it
 * gets word for word has one. That happens in a long conversation.
 */
export function ledgerToSend(messages: ChatMessage[], firstSent: number): string {
  if (statusNow(messages.slice(firstSent)).length > 0) return "";
  return statusNow(messages)
    .map((s) => `- **${s.label}**: ${s.value}`)
    .join("\n");
}

/** The ledger as it stands now: the one in the newest reply that has one. */
export function statusNow(messages: ChatMessage[]): StatusLine[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== "assistant") continue;
    const { status } = splitStatus(messages[i].content);
    if (status.length > 0) return status;
  }
  return [];
}
