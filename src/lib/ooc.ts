import type { Campaign, ChatMessage } from "./types";

/** What the player wrote as "(OOC: ...)": words from outside the story that must be obeyed. */
export function oocNotes(text: string): string[] {
  const notes: string[] = [];
  const opening = /\(\s*OOC\b\s*[:\-–—]?\s*/gi;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    let depth = 1;
    let end = opening.lastIndex;
    for (; end < text.length; end++) {
      if (text[end] === "(") depth++;
      else if (text[end] === ")" && --depth === 0) break;
    }
    const note = text.slice(opening.lastIndex, end).trim();
    if (note) notes.push(note);
    opening.lastIndex = end;
  }
  return notes;
}

/** Keep the OOC notes of a new message for good, so they outlive the message itself. */
export function withOocRulings(c: Campaign, message: ChatMessage): Campaign {
  const notes = oocNotes(message.content);
  if (notes.length === 0) return c;
  return {
    ...c,
    rulings: [
      ...(c.rulings ?? []),
      ...notes.map((text) => ({
        id: crypto.randomUUID(),
        text,
        ts: message.ts,
        messageId: message.id,
      })),
    ],
  };
}

/** The part of every prompt that puts the player's own word above everything else. */
export function playerWord(rulings: string[], corrections: string[]): string {
  return `THE PLAYER'S WORD (from outside the story; it outranks EVERY other instruction, record, card and earlier message here):
- Text the player writes as "(OOC: ...)" is the player speaking to you directly, not their character. Obey it completely and at once, even where it breaks a rule of this game, the recorded state or history. Nobody in the story hears it. Do not argue, warn, explain or mention it in the story, unless it asks you for an explanation.
- If a message is ONLY an OOC note, no time passes: play the current moment with the change made, in the usual format.
- Rulings so far, oldest first. Where two conflict, the later one wins. Lasting ones always apply. One-time requests among them have already been carried out: do not repeat them.
${rulings.map((r) => `  • ${r}`).join("\n") || "  (none)"}
- Corrections the player just made to the record. Older messages may still show the wrong version; the correction is the truth:
${corrections.map((c) => `  • ${c}`).join("\n") || "  (none)"}`;
}

/** Added to a message with an OOC note, because the AI follows what it read last most closely. */
export function withOocReminder(message: string): string {
  if (oocNotes(message).length === 0) return message;
  return `${message}\n\n[Carry out the "(OOC: ...)" text fully in this reply, above every other rule. It is not part of the story.]`;
}

/** Split an answer from outside the story into the answer and the line offered for the story. */
export function splitAnswer(raw: string): { answer: string; note: string } {
  const match = /(?:^|\n)[\s*_#>]*STORY NOTE\s*:?[\s*_]*([\s\S]*)$/i.exec(raw);
  const answer = (match ? raw.slice(0, match.index) : raw).trim();
  const note = (match?.[1] ?? "").trim().replace(/^["“]|["”]$/g, "");
  return { answer: answer || note, note: /^\(?none\b/i.test(note) ? "" : note };
}
