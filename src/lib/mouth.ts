/** When the voice started the word it is saying now, as reported by the browser. */
export interface Word {
  at: number;
  letters: number;
}

const MS_PER_LETTER = 62;
/** Voices that never report words get an even rhythm instead, with short rests. */
const RHYTHM = [0.3, 0.75, 0.45, 0.9, 0.5, 0.05, 0.65, 0.8, 0.3, 0, 0.1, 0.7, 0.5, 0.95, 0.35, 0.1];
const BEAT = 115;

/** How far the mouth is open at a moment, from 0 (closed) to 1. */
export function mouthOpening(
  now: number,
  startedAt: number | null,
  word: Word | null,
  rate = 1,
): number {
  if (startedAt === null) return 0;
  if (!word) {
    const beat = ((now - startedAt) * rate) / BEAT;
    const i = Math.floor(beat);
    const from = RHYTHM[i % RHYTHM.length];
    const to = RHYTHM[(i + 1) % RHYTHM.length];
    return from + (to - from) * (beat - i);
  }
  const length = (Math.max(2, word.letters) * MS_PER_LETTER) / rate;
  const t = (now - word.at) / length;
  if (t < 0 || t >= 1) return 0;
  // One opening for about every three letters, wider in the middle of the word.
  const syllables = Math.max(1, Math.round(word.letters / 3));
  return Math.abs(Math.sin(Math.PI * syllables * t)) * (0.45 + 0.5 * Math.sin(Math.PI * t));
}
