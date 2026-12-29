export interface VoiceLike {
  name: string;
  lang: string;
}

// Edge's online "Natural" voices, warmest and most expressive first.
const NATURAL_ORDER = [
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
// Older device voices, used only when no natural voice exists.
const DEVICE_VOICE =
  /\bfemale\b|\b(samantha|karen|victoria|zira|susan|hazel|moira|tessa|fiona|ava|allison|joanna|salli|serena|aria|jenny|sonia|libby|emma)\b/i;

/** "Microsoft AvaMultilingual Online (Natural) - English (United States)" -> "Ava" */
function naturalName(voice: VoiceLike): string | undefined {
  if (!/\(natural\)/i.test(voice.name)) return undefined;
  return /^Microsoft ([A-Z][a-z]+)/.exec(voice.name)?.[1];
}

function rank(voice: VoiceLike): number {
  // Edge has shipped versions that list voices with missing names or languages.
  if (!voice.name || !voice.lang?.toLowerCase().startsWith("en")) return -1;
  const natural = naturalName(voice);
  if (natural) return NATURAL_ORDER.indexOf(natural);
  return DEVICE_VOICE.test(voice.name) ? NATURAL_ORDER.length : -1;
}

export function isNatural(voice: VoiceLike): boolean {
  return naturalName(voice) !== undefined;
}

/** English female voices, best sounding first. Never includes male voices. */
export function femaleVoices<T extends VoiceLike>(voices: T[]): T[] {
  return voices.filter((v) => rank(v) >= 0).sort((a, b) => rank(a) - rank(b));
}

/** The voice the player chose if this device has it, otherwise the best one. */
export function selectFemaleVoice<T extends VoiceLike>(
  voices: T[],
  preferred?: string | null,
): T | undefined {
  const ranked = femaleVoices(voices);
  return ranked.find((v) => v.name === preferred) ?? ranked[0];
}

/** "Ava (United States)" style label for the voice menu. */
export function voiceLabel(voice: VoiceLike): string {
  const natural = naturalName(voice);
  if (!natural) return voice.name;
  const region = / - English \((.+)\)/.exec(voice.name)?.[1];
  const variant = /Multilingual/.test(voice.name) ? " 2" : "";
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
