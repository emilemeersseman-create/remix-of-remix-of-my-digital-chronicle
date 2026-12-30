import { fullName, rolesOf } from "./cast";
import { namedCard } from "./characters";
import { moodOf } from "./mood";
import { portraitOf } from "./portraits";
import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import { themeOf, type Theme } from "./theme";
import type { Campaign, ThemeChoice } from "./types";

// Who walks in, and whose melody plays then. Read from the "Present:" line that every
// reply already has. No AI call, and nothing about it is sent to the AI.

const keyOf = (c: Campaign, name: string) => fullName(c, name).toLowerCase();

export const themeChoice = (c: Campaign, name: string): ThemeChoice => c.themes?.[keyOf(c, name)] ?? {};

export function withTheme(c: Campaign, name: string, change: ThemeChoice): Campaign {
  const key = keyOf(c, name);
  return { ...c, themes: { ...c.themes, [key]: { ...c.themes?.[key], ...change } } };
}

/** Someone's melody. It sounds different as their feelings for the player change. */
export function themeFor(c: Campaign, name: string): Theme {
  const full = fullName(c, name);
  const voice = rolesOf(c).find((r) => r.name.toLowerCase() === full.toLowerCase())?.gender;
  const mood = moodOf(namedCard(c.world.characters, full)?.standing) ?? "neutral";
  return themeOf(full, { voice, mood, turn: themeChoice(c, name).turn });
}

/** Shared moments with the player from which someone matters. */
const MOMENTS = 3;
/** Replies someone spoke in from which they matter. */
const SPOKE = 4;

/** Whether someone matters enough for a melody, unless the player decided it. */
export function hasTheme(c: Campaign, name: string): boolean {
  const { play } = themeChoice(c, name);
  if (play) return play === "always";
  if (portraitOf(c, name)) return true;
  if ((namedCard(c.world.characters, name)?.history.length ?? 0) >= MOMENTS) return true;
  const key = keyOf(c, name);
  const spoke = c.messages.filter((m) => m.speakers?.some((s) => keyOf(c, s.name) === key));
  return spoke.length >= SPOKE;
}

/** Away for this many replies before someone can walk in again. */
const AWAY = 2;
/** More than this would be a parade. */
const MOST = 2;

/** Everyone with a melody who walks in during a reply, in the order in which it names them. */
export function entrancesIn(c: Campaign, messageId: string): string[] {
  const told = c.messages.filter((m) => m.role === "assistant");
  const at = told.findIndex((m) => m.id === messageId);
  const now = told[at]?.present;
  if (!now) return [];
  const before = told.slice(Math.max(0, at - AWAY), at);
  // Unknown who was there, so nobody can be said to walk in.
  if (before.some((m) => !m.present)) return [];
  const were = new Set(before.flatMap((m) => m.present!.map((n) => keyOf(c, n))));
  const names = [...new Set(now.map((n) => fullName(c, n)))];
  const story = storyOf(told[at].content);
  const place = (name: string) => {
    const first = namesOf(c, name).exec(story)?.index;
    return first ?? -1;
  };
  return names
    .filter((n) => !were.has(n.toLowerCase()) && hasTheme(c, n))
    .sort((a, b) => place(a) - place(b))
    .slice(0, MOST);
}

const storyOf = (content: string) => stripLedger(splitSuggestions(content).story);

const TITLE =
  /^(the|a|an|old|young|mr|mrs|ms|miss|dr|sir|lady|lord|madame|father|mother|sister|brother|captain|de|het|een|van|von|la|le|oude|jonge|meneer|mevrouw|vader|moeder)\.?$/i;

/** Finds someone in a text, by any of their names. */
function namesOf(c: Campaign, name: string): RegExp {
  const words = [name, ...(namedCard(c.world.characters, name)?.aliases ?? []), ...name.split(/\s+/)]
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !TITLE.test(w))
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<!\\p{L})(?:${words.join("|") || "(?!)"})(?!\\p{L})`, "iu");
}

/** Whether this is the moment for someone's melody: their name is read, they speak, or the reply never names them. */
export function isCue(
  c: Campaign,
  name: string,
  messageId: string,
  heard: { saying: string; speaker: string | null },
): boolean {
  const names = namesOf(c, name);
  if (heard.speaker?.toLowerCase() === name.toLowerCase() || names.test(heard.saying)) return true;
  const reply = c.messages.find((m) => m.id === messageId);
  return !reply || !names.test(storyOf(reply.content));
}
