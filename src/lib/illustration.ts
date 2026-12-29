import { fullName } from "./cast";
import { namedIn } from "./characters";
import type { KnownFace } from "./painter";
import { portraitOf } from "./portraits";
import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import type { Campaign, ChatMessage } from "./types";

/** People whose looks are described to the painter. */
const MAX_PEOPLE = 4;

/** The faces of the people in a reply, so the painter can show them as the player knows them. */
export function facesForPainter(
  c: Pick<Campaign, "world" | "portraits">,
  { content, present = [] }: Pick<ChatMessage, "content" | "present">,
): KnownFace[] {
  const cards = c.world.characters;
  const scene = stripLedger(splitSuggestions(content).story);
  // Who is there comes first. New people have no card yet, but may have a portrait.
  const people = new Map([
    ...namedIn(cards, scene).map((i) => [cards[i].name, cards[i].name] as const),
    ...present.map((n) => [fullName(c, n), n] as const),
  ]);
  const here = present.map((n) => fullName(c, n));
  return [...new Set([...here, ...people.keys()])]
    .flatMap((name) => {
      // The portrait may have been given before the full name was known.
      const portrait = portraitOf(c, name) ?? portraitOf(c, people.get(name)!);
      return portrait ? [{ name, image: portrait.image }] : [];
    })
    .slice(0, MAX_PEOPLE);
}

/** How many messages before the scene are looked at for what people are wearing. */
const EARLIER = 4;

/** The messages just before a reply, without lists and sums. */
export function justBefore(messages: ChatMessage[], id: string): string {
  const at = messages.findIndex((m) => m.id === id);
  return messages
    .slice(Math.max(0, at - EARLIER), Math.max(0, at))
    .map((m) => stripLedger(splitSuggestions(m.content).story).slice(0, 1500))
    .join("\n\n");
}

/** What the painter needs to know: the scene, its time and place, and how the people in it look. */
export function sceneForPainter(
  { setup, world }: Pick<Campaign, "setup" | "world">,
  reply: string,
  faces: KnownFace[] = [],
  earlier = "",
): string {
  const scene = stripLedger(splitSuggestions(reply).story);
  const people = namedIn(world.characters, scene)
    .slice(0, MAX_PEOPLE)
    .map((i) => world.characters[i])
    // A description could contradict the portrait, so whoever has one goes without.
    .filter((c) => c.look && !faces.some((f) => f.name === c.name))
    .map((c) => `- ${c.name}: ${c.look}`);
  return [
    `Time: ${world.currentDate || setup.era}`,
    `Place: ${[world.location, setup.setting].filter(Boolean).join(". ")}`,
    people.length ? `How the people look:\n${people.join("\n")}` : "",
    `What happens:\n${scene}`,
    earlier &&
      `What came just before. Do not paint this. Use it only to know what people are wearing and what the place looks like, unless that has changed since:\n${earlier}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
