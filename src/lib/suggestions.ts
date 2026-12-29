/** Buttons shown above the text box. */
const MAX_SUGGESTIONS = 3;

const HEADING = /^[\s*_#>]*What will you do\b[^\n]*$/i;
const ITEM = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/;
const LEDGER_ITEM = /^\W*(Location|Time|Funds|Stress|Inventory|Reputation)\W*:/i;

/**
 * Separate the story from the "What will you do?" list that the AI writes with
 * every reply. The list becomes buttons, so suggestions need no extra AI call.
 */
export function splitSuggestions(content: string): { story: string; suggestions: string[] } {
  const lines = content.split(/\r?\n/);
  const heading = lines.map((line) => HEADING.test(line)).lastIndexOf(true);
  if (heading === -1) return { story: content, suggestions: [] };

  const suggestions: string[] = [];
  let end = heading + 1;
  for (; end < lines.length; end++) {
    if (!lines[end].trim()) continue;
    const item = ITEM.exec(lines[end])?.[1];
    if (!item || LEDGER_ITEM.test(item)) break;
    const text = item.replace(/[*_`]/g, "").trim();
    if (text) suggestions.push(text);
  }
  if (suggestions.length === 0) return { story: content, suggestions };

  const before = lines
    .slice(0, heading)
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
