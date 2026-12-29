/** How someone feels about the player, for the colour around their face. */
export type Mood = "love" | "warm" | "neutral" | "wary" | "afraid" | "hostile";

export const MOODS: Record<Mood, { label: string; color: string }> = {
  love: { label: "In love or devoted", color: "oklch(0.7 0.17 5)" },
  warm: { label: "Friendly", color: "oklch(0.74 0.14 150)" },
  neutral: { label: "Neutral", color: "oklch(0.68 0.02 80)" },
  wary: { label: "Wary", color: "oklch(0.8 0.15 75)" },
  afraid: { label: "Afraid", color: "oklch(0.68 0.15 300)" },
  hostile: { label: "Hostile", color: "oklch(0.6 0.22 27)" },
};

// The strongest feeling comes first. Words are given by how they start, in English and Dutch.
const WORDS: [Mood, string][] = [
  [
    "hostile",
    "hostil|hate|hatred|loath|despis|furious|anger|angry|enrag|resent|contempt|vengeful|revenge|betray|enem|bitter|disgust|scorn|dislik|jealous|envi|envy|rival|vijand|haat|haten|woedend|boos|kwaad|veracht|wraak|verraden|verbitter|minacht|jaloers|afgunst",
  ],
  [
    "afraid",
    "afraid|fear|scared|terrif|frighten|intimidat|dread|bang|angst|doodsbang|geïntimideerd|vrees",
  ],
  [
    "love",
    "in love|loves|loving|adore|adoring|devot|infatuat|smitten|enamou?r|besotted|romantic|verliefd|houdt van|houdt zielsveel|aanbid|toegewijd|dol op",
  ],
  [
    "wary",
    "wary|warily|suspicio|suspect|distrust|mistrust|cautio|guarded|scept|skept|doubt|uneas|careful|reserved|disappoint|hurt|annoy|irritat|impatien|cold|cool|tense|strained|unsure|uncertain|on guard|wantrouw|argwan|voorzichtig|behoedzaam|achterdocht|sceptisch|twijfel|teleurgesteld|geërgerd|gereserveerd|gekwetst|koel|kil|gespannen",
  ],
  [
    "warm",
    "trust|like|likes|fond|friend|warm|loyal|grateful|gratitude|respect|admir|appreciat|affection|protective|proud|please|impressed|amused|ally|allied|kind|sympath|close|support|hopeful|vertrouw|vriend|dankbaar|loyaal|trouw|warm|gesteld op|mag je|bewonder|waardeer|trots|onder de indruk|geamuseerd|bondgenoot",
  ],
];
const NOT =
  /(?:\b(?:not|no|never|nor|without|hardly|lost|lack\w*|niet|geen|nooit|zonder|nauwelijks)|n['’]t)(?:\s+(?!but\b|maar\b)[\p{L}]+){0,2}\s*$/iu;

const NOT_AFTER = /^\p{L}*(?:\s+\p{L}+){0,2}\s+(?:niet|nooit)\b/iu;

/** Read from the few words on someone's card. Null when nothing is known yet. */
export function moodOf(standing?: string): Mood | null {
  if (!standing?.trim()) return null;
  let denied = false;
  for (const [mood, words] of WORDS)
    for (const m of standing.matchAll(new RegExp(`(?<!\\p{L})(?:${words})`, "giu"))) {
      const after = standing.slice(m.index + m[0].length);
      // Dutch often says it afterwards: "vertrouwt je niet".
      if (!NOT.test(standing.slice(0, m.index)) && !NOT_AFTER.test(after)) return mood;
      // "Does not trust you" is more than a missing friendship.
      if (mood === "warm" || mood === "love") denied = true;
    }
  return denied ? "wary" : "neutral";
}
