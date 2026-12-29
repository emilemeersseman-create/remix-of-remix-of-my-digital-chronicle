import { namedIn } from "./characters";
import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import type { Campaign } from "./types";

/** People whose looks are described to the painter. */
const MAX_PEOPLE = 4;

/** What the painter needs to know: the scene, its time and place, and how the people in it look. */
export function sceneForPainter(
  { setup, world }: Pick<Campaign, "setup" | "world">,
  reply: string,
): string {
  const scene = stripLedger(splitSuggestions(reply).story);
  const people = namedIn(world.characters, scene)
    .slice(0, MAX_PEOPLE)
    .map((i) => world.characters[i])
    .filter((c) => c.look)
    .map((c) => `- ${c.name}: ${c.look}`);
  return [
    `Time: ${world.currentDate || setup.era}`,
    `Place: ${[world.location, setup.setting].filter(Boolean).join(". ")}`,
    people.length ? `How the people look:\n${people.join("\n")}` : "",
    `What happens:\n${scene}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
