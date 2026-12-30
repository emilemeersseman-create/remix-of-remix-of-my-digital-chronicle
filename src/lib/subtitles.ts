/** A line under the picture, and where it starts in the text that is read. */
export interface Cue {
  from: number;
  text: string;
}

/** About two lines on the screen. */
const LONGEST = 96;

/** Cut a passage into subtitles, at the end of a sentence where that fits, or else at a comma or a space. */
export function cuesOf(text: string, longest = LONGEST): Cue[] {
  const cues: Cue[] = [];
  let from = 0;
  while (from < text.length) {
    from += /^\s*/.exec(text.slice(from))![0].length;
    if (from >= text.length) break;
    let end = text.length;
    if (end - from > longest) {
      const room = text.slice(from, from + longest + 1);
      const last = (pattern: RegExp) => [...room.matchAll(pattern)].at(-1);
      const after = (m?: RegExpMatchArray) => (m ? m.index! + m[0].length : 0);
      const sentence = after(last(/[.!?…]+["'”’»)]*(?=\s)/g));
      const clause = after(last(/[,;:–—]["'”’»)]*(?=\s)/g));
      const space = room.lastIndexOf(" ");
      // A very short subtitle flashes by, so then rather go on to the next comma or word.
      end =
        from +
        (sentence >= longest * 0.3 ? sentence : clause >= longest * 0.4 ? clause : space > 0 ? space : longest);
    }
    cues.push({ from, text: text.slice(from, end).trim() });
    from = end;
  }
  return cues;
}

/** The subtitle for the letter that is being read. */
export const cueAt = (cues: Cue[], letter: number): Cue | undefined =>
  cues.filter((c) => c.from <= letter).at(-1) ?? cues[0];
