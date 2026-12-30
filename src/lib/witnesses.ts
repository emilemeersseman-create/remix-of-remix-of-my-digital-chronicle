import { namedCard, namedIn } from "./characters";
import type { Character, ChatMessage } from "./types";

const LINE = /^[\s*_>#-]*Present[\s*_]*:[\s*_]*(.*)$/i;
const NOBODY = /^(nobody|no one|none|no-one|n\/a|alone|-|—)?$/i;
const PLAYER = /^(you|(the )?player( character)?)$/i;

/**
 * Cut the "Present: ..." line out of a reply. `present` is missing when the AI
 * left the line out: who was there is then unknown, which is not the same as nobody.
 */
export function splitPresent(reply: string): { content: string; present?: string[] } {
  const lines = reply.split(/\r?\n/);
  const at = lines.map((l) => LINE.test(l)).lastIndexOf(true);
  if (at === -1) return { content: reply };
  const present = LINE.exec(lines[at])![1]
    .replace(/\([^)]*\)/g, "")
    .split(/[,;]/)
    .map((n) =>
      n
        .replace(/[*_`]/g, "")
        .replace(/\.\s*$/, "")
        .trim(),
    )
    .filter((n) => !NOBODY.test(n) && !PLAYER.test(n));
  const content = [...lines.slice(0, at), ...lines.slice(at + 1)]
    .join("\n")
    .trimEnd()
    .replace(/\n\s*-{3,}$/, "")
    .trimEnd();
  return { content, present: [...new Set(present)] };
}

const PLACE = /^[\s*_>#-]*Place[\s*_]*:[\s*_]*(.+)$/i;

/** Cut the "Place: ..." line out of the end of a reply, where the storyteller writes one. */
export function splitPlace(reply: string): { content: string; place?: string } {
  const lines = reply.trimEnd().split(/\r?\n/);
  const at = lines.map((l) => PLACE.test(l)).lastIndexOf(true);
  if (at === -1 || at < lines.length - 4) return { content: reply };
  const place = PLACE.exec(lines[at])![1].replace(/[*_`]/g, "").replace(/\.\s*$/, "").trim();
  const content = [...lines.slice(0, at), ...lines.slice(at + 1)]
    .join("\n")
    .trimEnd()
    .replace(/\n\s*-{3,}$/, "")
    .trimEnd();
  return { content, ...(place && { place }) };
}

/** A message as the AI reads it, with its place and witnesses where they are known. */
export function withWitnesses(text: string, m: Pick<ChatMessage, "present" | "place">): string {
  return [
    text,
    [m.place && `Place: ${m.place}`, m.present && `Present: ${m.present.join(", ") || "nobody"}`]
      .filter(Boolean)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Who was in the latest scene, or undefined when that is not known. */
export function presentNow(messages: ChatMessage[]): string[] | undefined {
  return messages.filter((m) => m.role === "assistant").at(-1)?.present;
}

/** Who matters for the coming reply: those present, and those the player's action names. */
export interface Scene {
  present: string[];
  named: string[];
}

export function sceneFor(
  cards: Character[],
  present: string[] | undefined,
  action: string,
): Scene | undefined {
  if (!present) return undefined;
  return {
    present: [...new Set(present.map((n) => namedCard(cards, n)?.name ?? n))],
    named: namedIn(cards, action).map((i) => cards[i].name),
  };
}

/** How the storyteller keeps apart what each character knows. */
export const WITNESS_RULES = `WHO KNOWS WHAT:
- Characters do not share one memory. Someone knows only what they saw or heard themselves, what somebody told them in the story, and what is public.
- "Present:" under an earlier reply lists who witnessed that scene, including the player's action just before it. Anyone not listed does not know what was said or done there, however much it matters to them. They may only guess, ask, or hear it from someone who knows. A reply without that line is unmarked: judge from the scene who was there.
- Records, cards and summaries here are for you, the storyteller. That something is written there does not mean anyone present knows it.`;

/** How each reply ends, so the app can keep the witnesses. */
export const PRESENT_FORMAT = `After everything else, close with one last line that the app removes and keeps as the record of who witnessed this scene:
Present: <names of everyone besides the player who could see or hear this scene, as on their cards, separated by commas; or "nobody">
Leave out people who are only mentioned, and people too far away to hear.`;

/** Asked for where the ledger has no location. The map is drawn from it. */
export const PLACE_FORMAT = `Right before that last line, write where the scene ends, on a line the app removes too:
Place: <building or spot>, <town>
Keep it short, and write a place exactly the same way every time the story is there.`;
