import type { Delivery } from "./types";

// How a line is said: whispered, shouted, or in a mood. The storyteller
// writes it in the speaker's mark; for lines without it, the words around the
// quote tell ("she whispers"). No AI call.

/** In a mark, in any wording the storyteller comes up with. */
export function markedDelivery(word: string): Delivery | undefined {
  if (/whisper|fluister/i.test(word)) return "whisper";
  if (/scream|shriek|screech|gil|krijs/i.test(word)) return "scream";
  if (/shout|yell|roar|loud|schreeuw|roep/i.test(word)) return "shout";
  if (/soft|quiet|murmur|mutter|zacht|mompel/i.test(word)) return "soft";
  if (/happy|cheer|joy|excite|laugh|playful|blij|vrolijk/i.test(word)) return "happy";
  if (/sad|cry|tear|sob|grie|verdriet|huil/i.test(word)) return "sad";
  if (/ang(ry|er)|furious|boos|woed/i.test(word)) return "angry";
  if (/afraid|scared|fear|terrif|nervous|bang|angst/i.test(word)) return "afraid";
  if (/seduct|sensual|flirt|sultry|verleid/i.test(word)) return "seductive";
  return undefined;
}

const CUES: [Delivery, RegExp][] = [
  ["whisper", /\b(whisper(s|ed|ing)?|fluister(t|de|den|en|end|toon)?)\b/i],
  [
    "scream",
    /\b(scream(s|ed|ing)?|shriek(s|ed|ing)?|screech(es|ed|ing)?|gil(t|de|den|len|lend)|krijs(t|te|ten|en|end)?)\b/i,
  ],
  [
    "shout",
    /\b(shout(s|ed|ing)?|yell(s|ed|ing)?|roar(s|ed|ing)?|bellow(s|ed|ing)?|(cr(y|ies|ied)|calls?|called) out|schreeuw(t|de|den|en|end)?|roep(t|en|end)?|riep(en)?|brul(t|de|den|len|lend)?|bulder(t|de|den|en|end)?)\b/i,
  ],
  [
    "soft",
    /\b(softly|quietly|murmur(s|ed|ing)?|mutter(s|ed|ing)?|under (his|her|their) breath|zacht(jes)?|mompel(t|de|den|en|end)?|prevel(t|de|den|en|end)?)\b/i,
  ],
];
/** Moods come after loudness: someone who "shouts angrily" shouts. */
const MOODS: [Delivery, RegExp][] = [
  [
    "angry",
    /\b(angrily|furiously|snap(s|ped)|snarl(s|ed|ing)?|growl(s|ed|ing)?|boos|woedend|kwaad|snauw(t|de|den|en|end)?|grauw(t|de|end)|grom(t|de|mend))\b/i,
  ],
  [
    "afraid",
    /\b(fearfully|nervously|trembling|stammer(s|ed|ing)?|stutter(s|ed|ing)?|angstig|bang|bevend|trillend|stamel(t|de|den|end)|stotter(t|de|den|end))\b/i,
  ],
  [
    "sad",
    /\b(sadly|sob(s|bed|bing)?|tearfully|weep(s|ing)?|wept|in tears|verdrietig|droevig|snik(t|te|ten|kend)|huil(t|de|end)|in tranen)\b/i,
  ],
  [
    "happy",
    /\b(happily|cheerfully|excitedly|laugh(s|ed|ing)?|giggl(es|ed|ing)|beam(s|ed|ing)|blij|vrolijk|opgewekt|enthousiast|lach(t|te|ten|end)|giechel(t|de|end))\b/i,
  ],
  [
    "seductive",
    /\b(seductively|sultrily|flirtatiously|purr(s|ed|ing)?|verleidelijk|zwoel|flirterig|spin(t|nend))\b/i,
  ],
];
const PLAIN =
  /\b(say(s|ing)?|said|ask(s|ed|ing)?|repl(y|ies|ied)|answer(s|ed|ing)?|add(s|ed)|tells?|told|zeg(t|gen)|zei(den)?|vra(ag|agt|gen)|vroeg(en)?|antwoord(t|de|den|en)?|vervolg(t|de))\b/i;
const NOT = /\b(not|never|without|stops?|stopped|n't|niet|nooit|geen|zonder|stopt)\b|n['’]t\b/i;

/** What one clause says about the voice: a way of speaking, "plain", or nothing. */
function inClause(clause: string): Delivery | "plain" | undefined {
  const cue = [...CUES, ...MOODS].find(([, words]) => words.test(clause));
  if (cue) return NOT.test(clause) ? "plain" : cue[0];
  return PLAIN.test(clause) ? "plain" : undefined;
}

const CLAUSE = /[,;:]|\s(?:and|then|but|en|dan|maar)\s/i;

/** How the text around a quote says it is spoken. The quote runs from `at` to `end`. */
export function toldDelivery(text: string, at: number, end: number): Delivery | undefined {
  // The lead-in counts first, from the end of the last sentence or quote: she whispers "come in".
  const before = /[^.!?…\n"“”„«»]*$/.exec(
    text.slice(Math.max(0, at - 160), at).replace(/[*_]/g, ""),
  )![0];
  for (const clause of before.split(CLAUSE).reverse()) {
    const said = inClause(clause);
    if (said) return said === "plain" ? undefined : said;
  }
  // Then what follows: "Come in," she whispers.
  const rest = text.slice(end, end + 120);
  // "Go." He shouts at the dog. That is a new sentence, not about the quote.
  if (/\.["”“'’»]?$/.test(text.slice(at, end)) && /^[\s*_]*\p{Lu}/u.test(rest)) return undefined;
  const after = /^[\s,*_]*([^.!?…\n"“”„«»,;:]*)/.exec(rest)![1];
  const said = inClause(after);
  return said === "plain" ? undefined : said;
}

/** What it does to a browser voice. These can't truly whisper or scream, only come close. */
export const BROWSER_SOUND: Record<
  Delivery | "normal",
  { volume: number; rate: number; pitch: number }
> = {
  // Just below full volume, so that shouting can be louder.
  normal: { volume: 0.8, rate: 1, pitch: 1 },
  whisper: { volume: 0.35, rate: 0.88, pitch: 0.92 },
  soft: { volume: 0.55, rate: 0.93, pitch: 0.97 },
  shout: { volume: 1, rate: 1.08, pitch: 1.15 },
  scream: { volume: 1, rate: 1.12, pitch: 1.35 },
  happy: { volume: 0.88, rate: 1.06, pitch: 1.12 },
  sad: { volume: 0.6, rate: 0.84, pitch: 0.9 },
  angry: { volume: 1, rate: 1.06, pitch: 0.93 },
  afraid: { volume: 0.62, rate: 1.12, pitch: 1.14 },
  seductive: { volume: 0.55, rate: 0.82, pitch: 0.88 },
};
