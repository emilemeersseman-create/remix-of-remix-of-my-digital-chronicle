/** Buttons shown above the text box. */
const MAX_SUGGESTIONS = 3;

const HEADING =
  /^[\s*_#>-]*(?:What (?:will|do|would) you (?:like to )?do\b[^\n]*|(?:(?:Three|Your|Possible) )?(?:Suggestions|Suggested actions|Options)(?: for you)?[\s*_:]*)$/i;
const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/;
const LEDGER_ITEM = /^\W*(Location|Time|Funds|Stress|Inventory|Reputation)\W*:/i;

/** A line of the ledger, such as "- **Net change:** ...". */
const LABELLED = /^\s*(?:[-*•]\s+)?\*\*[^*\n]+(?::\*\*|\*\*\s*:)/;
const RULE = /^\s*-{3,}\s*$/;

/**
 * Where the suggestions start when the AI forgot their heading: two to four
 * plain list items at the very end, right after a rule or the ledger.
 */
function bareList(lines: string[]): number {
  let start = lines.length;
  let items = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.trim()) continue;
    const item = /^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(line)?.[1];
    if (item && !LABELLED.test(line) && !LEDGER_ITEM.test(item)) {
      start = i;
      items++;
      continue;
    }
    const afterLedger = RULE.test(line) || LABELLED.test(line) || LEDGER_ITEM.test(line);
    return afterLedger && items >= 2 && items <= 4 ? start : -1;
  }
  return -1;
}

/**
 * Separate the story from the "What will you do?" list that the AI writes with
 * every reply. The list becomes buttons, so suggestions need no extra AI call.
 */
export function splitSuggestions(content: string): { story: string; suggestions: string[] } {
  const lines = content.split(/\r?\n/);
  const heading = lines.map((line) => HEADING.test(line)).lastIndexOf(true);
  const bare = heading === -1 ? bareList(lines) : -1;
  if (heading === -1 && bare === -1) return { story: content, suggestions: [] };
  const top = heading === -1 ? bare : heading;

  const suggestions: string[] = [];
  let end = heading === -1 ? bare : heading + 1;
  for (; end < lines.length; end++) {
    if (!lines[end].trim()) continue;
    const item = ITEM.exec(lines[end])?.[1];
    if (!item || LEDGER_ITEM.test(item)) break;
    const text = item.replace(/[*_`]/g, "").trim();
    if (text) suggestions.push(text);
  }
  if (suggestions.length === 0) return { story: content, suggestions };

  const before = lines
    .slice(0, top)
    .join("\n")
    .trimEnd()
    .replace(/\n\s*-{3,}$/, "")
    .trimEnd();
  const after = lines.slice(end).join("\n").trim();
  return {
    story: [before, after].filter(Boolean).join("\n\n"),
    suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
  };
}

/** Text box content after pressing a suggestion: swaps suggestions, but keeps the player's own words. */
export function withSuggestion(input: string, picked: string, suggestions: string[]): string {
  const typed = input.trim();
  return !typed || suggestions.includes(typed) ? picked : `${typed} ${picked}`;
}
