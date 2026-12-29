import { namedIn } from "./characters";
import type { KnownFace } from "./painter";
import { portraitOf } from "./portraits";
import { stripLedger } from "./speech";
import { splitSuggestions } from "./suggestions";
import type { Campaign } from "./types";

/** People whose looks are described to the painter. */
const MAX_PEOPLE = 4;

/** The faces of those people, so the painter can show them as the player knows them. */
export function facesForPainter(c: Campaign, reply: string): KnownFace[] {
  const scene = stripLedger(splitSuggestions(reply).story);
  return namedIn(c.world.characters, scene)
    .slice(0, MAX_PEOPLE)
    .flatMap((i) => {
      const { name } = c.world.characters[i];
      const portrait = portraitOf(c, name);
      // Someone's own picture is only used when the player says it is a made-up face.
      return portrait && (portrait.from === "painted" || portrait.madeUp)
        ? [{ name, image: portrait.image }]
        : [];
    });
}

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
