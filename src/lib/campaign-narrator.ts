import { namedCard } from "./characters";
import type { NarratorFace } from "./narrator-face";
import { pictureMark } from "./picture-mark";
import { portraitOf, withPortrait } from "./portraits";
import type { Mouth } from "./talking-photo";
import type { Campaign, CharacterNarrator } from "./types";
import { presentNow } from "./witnesses";

/** Everyone who can narrate: people with a card, newest first, and whoever is in the scene. */
export function possibleNarrators({
  world,
  messages,
}: Pick<Campaign, "world" | "messages">): string[] {
  const names = (presentNow(messages) ?? []).map((n) => namedCard(world.characters, n)?.name ?? n);
  return [...new Set([...names, ...world.characters.map((c) => c.name).reverse()])];
}

/** Whether someone is a man or a woman, by how their card speaks of them. The player can change it. */
export function guessVoice(
  { world, messages }: Pick<Campaign, "world" | "messages">,
  name: string,
): CharacterNarrator["voice"] {
  const card = namedCard(world.characters, name);
  const known = card
    ? [card.who, card.look, card.nature, card.wants, card.family, ...card.history].join(" ")
    : "";
  // Someone without a card yet: the sentences that name them.
  const first = (card?.name ?? name).split(" ")[0];
  const told = messages
    .slice(-6)
    .flatMap((m) => m.content.split(/(?<=[.!?])\s+/).filter((s) => first && s.includes(first)))
    .join(" ");
  const score = (text: string) =>
    (text.match(
      /\b(he|him|his|himself|man|father|son|brother|husband|uncle|mr|sir|hij|hem|zijn|vader|zoon|broer|heer)\b/gi,
    )?.length ?? 0) -
    (text.match(
      /\b(she|her|hers|herself|woman|mother|daughter|sister|wife|aunt|mrs|ms|miss|madame|zij|haar|vrouw|moeder|dochter|zus|mevrouw)\b/gi,
    )?.length ?? 0);
  return (score(known) || score(told)) > 0 ? "man" : "woman";
}

/** The character who narrates this campaign, with the face to show. Null for the app's own narrator. */
export function narratorOf(c: Pick<Campaign, "world" | "portraits" | "narrator" | "voices">): {
  name: string;
  voice: CharacterNarrator["voice"];
  /** The voice the player chose for them. */
  chosen?: string;
  /** Whether the picture differs from the character's own portrait. */
  own: boolean;
  /** Null while the character has no picture. */
  face: Extract<NarratorFace, { kind: "photo" }> | null;
} | null {
  if (!c.narrator) return null;
  const { name, voice, image: ownImage, lips } = c.narrator;
  const portrait = portraitOf(c, name);
  const image = ownImage ?? portrait?.image;
  // Where the lips are only counts for the picture they were found in.
  const mouth = image && lips?.of === pictureMark(image) ? lips.mouth : undefined;
  return {
    name,
    voice,
    chosen: c.voices?.[name.trim().toLowerCase()],
    own: !!ownImage,
    face: image
      ? { kind: "photo", image, mouth, moods: ownImage ? undefined : portrait?.moods }
      : null,
  };
}

/** Let someone narrate, or nobody in particular. */
export function withNarrator(c: Campaign, name: string | null): Campaign {
  if (!name) return { ...c, narrator: undefined };
  return c.narrator?.name === name ? c : { ...c, narrator: { name, voice: guessVoice(c, name) } };
}

/** Remember where the lips are in the picture that is shown. */
export function withLips(c: Campaign, image: string, mouth: Mouth): Campaign {
  return c.narrator
    ? { ...c, narrator: { ...c.narrator, lips: { of: pictureMark(image), mouth } } }
    : c;
}

/** Give the narrating character a picture. Without a portrait it becomes the portrait too; otherwise only the narrator changes. */
export function withNarratorPicture(c: Campaign, image: string, mouth?: Mouth): Campaign {
  if (!c.narrator) return c;
  const portrait = portraitOf(c, c.narrator.name);
  const shared = !portrait || portrait.image === image;
  let next: Campaign = { ...c, narrator: { ...c.narrator, image: shared ? undefined : image } };
  if (!portrait) next = withPortrait(next, c.narrator.name, { image, from: "uploaded" });
  return mouth ? withLips(next, image, mouth) : next;
}

/** Show the character's own portrait again. */
export const withSamePicture = (c: Campaign): Campaign =>
  c.narrator ? { ...c, narrator: { ...c.narrator, image: undefined } } : c;
