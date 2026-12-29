import { guessVoice } from "./campaign-narrator";
import { namedCard } from "./characters";
import { isNatural, naturalName, voicesOf, type Gender, type Language, type VoiceLike } from "./speech";
import type { Campaign, Speaker } from "./types";

/** Someone who speaks in the story. */
export interface Role {
  name: string;
  gender: Gender;
  /** The voice the player chose for them. */
  chosen?: string;
}

type Cast = Pick<Campaign, "world" | "messages" | "voices" | "narrator">;

const norm = (s: string) => s.trim().toLowerCase();

type People = Pick<Campaign, "world"> & Partial<Pick<Campaign, "messages">>;

/** Every name in the story: those on cards, and those who were present or spoke but have no card yet. */
function knownNames({ world, messages = [] }: People, newest: Speaker[] = []): string[] {
  const names = [
    ...world.characters.map((c) => c.name),
    ...messages.flatMap((m) => [...(m.present ?? []), ...(m.speakers ?? []).map((s) => s.name)]),
    ...newest.map((s) => s.name),
  ];
  return [...new Map(names.map((n) => [norm(n), n.trim()])).values()];
}

/**
 * The full name of a speaker. The storyteller sometimes uses only a first or
 * last name. `newest` is a reply that may not be in the campaign yet.
 */
export function fullName(
  c: People,
  name: string,
  newest: Speaker[] = [],
  known = knownNames(c, newest),
): string {
  const { characters } = c.world;
  const card = namedCard(characters, name);
  if (card) return card.name;
  const word = norm(name);
  const partOf = (full: string) => norm(full) !== word && norm(full).split(/\s+/).includes(word);
  const cards = characters.filter((k) => partOf(k.name));
  if (cards.length > 0) return cards.length === 1 ? cards[0].name : name;
  const near = known.filter(partOf);
  return near.length === 1 ? near[0] : name;
}

/**
 * Everyone who ever spoke, in the order in which they first did, so that voices
 * stay the same from one reply to the next. `newest` is the reply about to be read.
 */
export function rolesOf(c: Cast, newest: Speaker[] = []): Role[] {
  const roles = new Map<string, Role>();
  const told = new Set<string>();
  const known = knownNames(c, newest);
  for (const s of [...c.messages.flatMap((m) => m.speakers ?? []), ...newest]) {
    const name = fullName(c, s.name, newest, known);
    const role = roles.get(norm(name));
    if (!role)
      roles.set(norm(name), {
        name,
        gender: s.voice ?? guessVoice(c, name),
        // A voice may have been chosen before the full name was known.
        chosen: c.voices?.[norm(name)] ?? c.voices?.[norm(s.name)],
      });
    else if (s.voice && !told.has(norm(name))) role.gender = s.voice;
    if (s.voice) told.add(norm(name));
  }
  return [...roles.values()];
}

/** Choose a voice for someone, or null to let the app choose. It is also their voice when they narrate. */
export function withVoice(
  c: Campaign,
  name: string,
  voice: string | null,
  gender?: Gender,
): Campaign {
  const voices = { ...c.voices };
  delete voices[norm(name)];
  if (voice) voices[norm(name)] = voice;
  const narrates = c.narrator && norm(c.narrator.name) === norm(name);
  return {
    ...c,
    voices,
    narrator: narrates && gender ? { ...c.narrator!, voice: gender } : c.narrator,
  };
}

export interface CastVoice<T> {
  voice: T;
  /** Changed a little when two people have to share a voice. */
  pitch: number;
}

const PITCHES = [1, 0.88, 1.12];
const soundOf = (v: VoiceLike) => naturalName(v) ?? v.name;

/** One voice per way of sounding: Edge lists some of them twice. */
export function castable<T extends VoiceLike>(voices: T[], language: Language, gender: Gender): T[] {
  // The player's own voices are for whoever the player gives them to.
  const all = voicesOf(voices, language, gender).filter((v) => !v.own);
  const good = all.some(isNatural) ? all.filter(isNatural) : all;
  return good.filter((v, i) => good.findIndex((o) => soundOf(o) === soundOf(v)) === i);
}

function numberOf(name: string): number {
  let n = 7;
  for (const letter of norm(name)) n = (n * 31 + letter.charCodeAt(0)) >>> 0;
  return n;
}

/**
 * The voice the player chose. It may be one for the other language, which then
 * reads with an accent. Undefined while this device doesn't have it.
 */
export function chosenVoice<T extends VoiceLike>(
  voices: T[],
  name: string | undefined,
  language: Language,
): T | undefined {
  if (!name) return undefined;
  return [language, language === "en" ? "nl" : "en"]
    .flatMap((l) => (["woman", "man"] as const).flatMap((g) => voicesOf(voices, l as Language, g)))
    .find((v) => v.name === name);
}

/** Give everyone a voice. Nobody sounds like the narrator, or like someone else, while there are voices left. */
export function castVoices<T extends VoiceLike>(
  roles: Role[],
  voices: T[],
  language: Language,
  narrator?: VoiceLike,
): Map<string, CastVoice<T>> {
  const uses = new Map<string, number>();
  const cast = new Map<string, CastVoice<T>>();
  for (const { name, gender, chosen } of roles) {
    const wanted = chosenVoice(voices, chosen, language);
    if (wanted) {
      uses.set(soundOf(wanted), (uses.get(soundOf(wanted)) ?? 0) + 1);
      cast.set(name, { voice: wanted, pitch: 1 });
      continue;
    }
    const all = castable(voices, language, gender);
    const others = all.filter((v) => !narrator || soundOf(v) !== soundOf(narrator));
    const pool = others.length > 0 ? others : all;
    if (pool.length === 0) continue;
    const used = (v: T) => uses.get(soundOf(v)) ?? 0;
    const least = Math.min(...pool.map(used));
    const start = numberOf(name) % pool.length;
    const voice = [...pool.slice(start), ...pool.slice(0, start)].find((v) => used(v) === least)!;
    // Sharing the narrator's own voice counts as sharing too.
    const turn = least + (others.length > 0 ? 0 : 1);
    uses.set(soundOf(voice), least + 1);
    cast.set(name, { voice, pitch: PITCHES[turn % PITCHES.length] });
  }
  return cast;
}
