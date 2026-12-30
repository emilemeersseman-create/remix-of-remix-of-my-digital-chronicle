import { namedCard } from "./characters";
import { loadForPortrait } from "./pictures";
import { squarePicture, type Crop } from "./square";
import type { Campaign, MoodPictures, Portrait, WorldState } from "./types";

/** Small enough to keep inside the campaign, so portraits come along in backups, files and "what if" paths. */
const SIZE = 448;

const norm = (s: string) => s.trim().toLowerCase();

/** Every name someone's portrait may be kept under. */
function namesOf(world: WorldState, name: string): string[] {
  const card = namedCard(world.characters, name);
  return [...new Set([name, ...(card ? [card.name, ...card.aliases] : [])].map(norm))];
}

type Faces = Pick<Campaign, "world" | "portraits">;

export function portraitOf({ world, portraits }: Faces, name: string): Portrait | undefined {
  if (!portraits) return undefined;
  const key = namesOf(world, name).find((n) => portraits[n]);
  return key ? portraits[key] : undefined;
}

/** Give someone a portrait, or take it away. */
export function withPortrait(c: Campaign, name: string, portrait: Portrait | null): Campaign {
  const portraits = { ...c.portraits };
  for (const n of namesOf(c.world, name)) delete portraits[n];
  if (portrait) portraits[norm(name)] = portrait;
  return { ...c, portraits };
}

/** Give someone other moods, unless the face they belong to was changed in the meantime. */
export function withMoods(
  c: Campaign,
  name: string,
  face: string,
  change: (moods: MoodPictures) => MoodPictures,
): Campaign {
  const portrait = portraitOf(c, name);
  if (portrait?.image !== face) return c;
  const moods = change(portrait.moods ?? {});
  return withPortrait(c, name, {
    ...portrait,
    moods: Object.keys(moods).length > 0 ? moods : undefined,
  });
}

export async function portraitFrom(
  source: Blob | string,
  from: Portrait["from"],
  crop?: Crop,
): Promise<Portrait> {
  return { image: await squarePicture(source, SIZE, crop), from };
}

interface Lineage {
  generations?: {
    name: string;
    relation: string;
    bornYear: string;
    diedYear?: string;
    notes: string;
  }[];
}

/** What the painter needs to know about someone. Never what they secretly know or want. */
export function personForPainter(
  { setup, world }: Pick<Campaign, "setup" | "world">,
  name: string,
): string {
  const card = namedCard(world.characters, name);
  const ancestor = (world as WorldState & Lineage).generations?.find(
    (g) => norm(g.name) === norm(name),
  );
  const time = ancestor
    ? `${ancestor.bornYear} to ${ancestor.diedYear || world.currentDate || setup.era}`
    : world.currentDate || setup.era;
  return [
    `Name: ${card?.name ?? name}`,
    `Lives in: ${[time, setup.setting].filter(Boolean).join(", ")}`,
    card?.who && `Who they are: ${card.who}`,
    card?.look && `Look: ${card.look}`,
    (card?.born || ancestor?.bornYear) && `Born: ${card?.born || ancestor?.bornYear}`,
    ancestor && `In the family: ${ancestor.relation}. ${ancestor.notes}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Faces a new campaign starts with: those from the world it continues in, and pictures added to side characters. */
export async function startingPortraits(
  c: Campaign,
  source?: Pick<Campaign, "portraits">,
): Promise<Campaign["portraits"]> {
  let next: Campaign = { ...c, portraits: { ...source?.portraits } };
  const done = new Set<string>();
  for (const picture of c.setup.pictures ?? []) {
    if (picture.target?.list !== "characters" || done.has(picture.target.key)) continue;
    done.add(picture.target.key);
    try {
      const portrait = await portraitFrom(await loadForPortrait(picture), "uploaded");
      next = withPortrait(next, picture.target.key, portrait);
    } catch (e) {
      console.error("a picture could not be used as a portrait:", e);
    }
  }
  return next.portraits;
}
