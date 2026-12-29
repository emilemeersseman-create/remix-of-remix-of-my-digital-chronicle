export interface VoiceLike {
  name: string;
  lang: string;
  /** One of the player's own voices, see own-voices.ts. */
  own?: true;
}

/** Languages the narrator can read. */
export type Language = "en" | "nl";

export type Gender = "woman" | "man";

// Edge's online "Natural" voices, warmest and most expressive first.
const ENGLISH_ORDER = [
  "Ava",
  "Emma",
  "Aria",
  "Jenny",
  "Michelle",
  "Sonia",
  "Libby",
  "Natasha",
  "Clara",
  "Emily",
  "Leah",
  "Molly",
  "Neerja",
];
const WOMEN: Record<Language, string[]> = {
  en: ENGLISH_ORDER,
  // Dena is Flemish, Colette and Fenna are from the Netherlands. Ava and Emma are multilingual.
  nl: ["Dena", "Colette", "Fenna", "Ava", "Emma"],
};
// For a character who narrates. Andrew and Brian are multilingual.
const MEN: Record<Language, string[]> = {
  en: ["Andrew", "Brian", "Christopher", "Ryan", "Eric", "Guy", "Steffan", "Roger", "Thomas", "William", "Liam", "Connor"],
  nl: ["Arnaud", "Maarten", "Andrew", "Brian"],
};
const NATURAL_ORDER = { woman: WOMEN, man: MEN };
/** Edge's multilingual voices are listed as English, but read other languages too. */
const isMultilingual = (voice: VoiceLike) => /Multilingual/.test(voice.name);
// Older device voices, used only when no natural voice exists.
const ENGLISH_DEVICE =
  /\bfemale\b|\b(samantha|karen|victoria|zira|susan|hazel|moira|tessa|fiona|ava|allison|joanna|salli|serena|aria|jenny|sonia|libby|emma)\b/i;

/** "Microsoft AvaMultilingual Online (Natural) - English (United States)" -> "Ava" */
export function naturalName(voice: VoiceLike): string | undefined {
  if (!/\(natural\)/i.test(voice.name)) return undefined;
  return /^Microsoft ([A-Z][a-z]+)/.exec(voice.name)?.[1];
}

const DEVICE_VOICE: Record<Gender, Record<Language, RegExp>> = {
  woman: { en: ENGLISH_DEVICE, nl: /\bfemale\b|\b(ellen|claire)\b/i },
  man: {
    en: /\bmale\b|\b(david|mark|george|james|richard|daniel|alex|fred|oliver|arthur|aaron)\b/i,
    nl: /\bmale\b|\b(frank|bart|xander)\b/i,
  },
};

function rank(voice: VoiceLike, language: Language, gender: Gender): number {
  // Edge has shipped versions that list voices with missing names or languages.
  if (!voice.name || !voice.lang) return -1;
  // Own voices are women's, and are only used when the player chose them.
  if (voice.own) return gender === "woman" && voice.lang.startsWith(language) ? 1000 : -1;
  if (!voice.lang.toLowerCase().startsWith(language) && !isMultilingual(voice)) return -1;
  const natural = naturalName(voice);
  if (natural) return NATURAL_ORDER[gender][language].indexOf(natural);
  return DEVICE_VOICE[gender][language].test(voice.name) ? NATURAL_ORDER[gender][language].length : -1;
}

export function isNatural(voice: VoiceLike): boolean {
  return naturalName(voice) !== undefined;
}

/** Voices of women or men in a language, best sounding first. Never mixes the two. */
export function voicesOf<T extends VoiceLike>(voices: T[], language: Language, gender: Gender): T[] {
  return voices
    .filter((v) => rank(v, language, gender) >= 0)
    .sort((a, b) => rank(a, language, gender) - rank(b, language, gender));
}

export const femaleVoices = <T extends VoiceLike>(voices: T[], language: Language = "en"): T[] =>
  voicesOf(voices, language, "woman");

/** The voice the player chose if this device has it, otherwise the best one. */
export function selectFemaleVoice<T extends VoiceLike>(
  voices: T[],
  preferred?: string | null,
  language: Language = "en",
): T | undefined {
  const ranked = femaleVoices(voices, language);
  return ranked.find((v) => v.name === preferred) ?? ranked[0];
}

/** "Ava (United States)" style label for the voice menu. */
export function voiceLabel(voice: VoiceLike): string {
  const natural = naturalName(voice);
  if (!natural) return voice.name;
  const region = / - [^(]+ \((.+)\)$/.exec(voice.name)?.[1];
  const variant = isMultilingual(voice) ? " 2" : "";
  return `${natural}${variant}${region ? ` (${region})` : ""}`;
}

/** Leave out the ledger section, whose sums are for looking at rather than listening to. */
export function stripLedger(content: string): string {
  return content
    .split(/\n[ \t]*-{3,}[ \t]*(?=\n|$)/)
    .map((section) => {
      if (!/^\W*Ledger\b/i.test(section)) return section.trim();
      // The suggestions may follow the ledger without a dividing line.
      return /^.*What will you do[\s\S]*/im.exec(section)?.[0].trim() ?? "";
    })
    .filter(Boolean)
    .join("\n\n");
}

const COMMON_WORDS: Record<Language, RegExp> = {
  en: /\b(the|and|of|to|you|your|with|that|for|but|his|her|was|not|from|at)\b/gi,
  nl: /\b(de|het|een|en|van|je|jij|jouw|met|dat|niet|zijn|haar|maar|naar|voor|op|zit|ik)\b/gi,
};

/** The language a text is written in, told by its most common words. English when in doubt. */
export function languageOf(text: string): Language {
  const count = (language: Language) => text.match(COMMON_WORDS[language])?.length ?? 0;
  return count("nl") > count("en") ? "nl" : "en";
}

export function spokenText(markdown: string): string {
  return (
    markdown
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/^\s*[->]+\s*/gm, "")
      .replace(/[*_`#]/g, "")
      // Edge's online voices fail on unescaped markup characters.
      .replace(/\s*&\s*/g, " and ")
      .replace(/[<>]/g, "")
      .trim()
  );
}

/**
 * Split into pieces that end on a sentence, because browsers can cut off long
 * passages. Paragraphs stay separate so the voice pauses between them.
 */
export function speechChunks(text: string, max = 280): string[] {
  const chunks: string[] = [];
  for (const paragraph of text.split(/\n+/)) {
    let current = "";
    for (const sentence of paragraph.trim().match(/.+?(?:[.!?…]+["'”’)]*(?=\s|$)|$)/g) ?? []) {
      if (current && current.length + sentence.length > max) {
        chunks.push(current.trim());
        current = "";
      }
      current += sentence;
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks.filter((chunk) => /[\p{L}\p{N}]/u.test(chunk));
}
