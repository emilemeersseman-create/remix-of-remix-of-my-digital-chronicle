import { useEffect, useState } from "react";
import { useNarrator } from "@/lib/narrator";

/** Words of the narrator up to this many letters belong to the line before them. */
const SHORT = 60;

/** The character to show while the story is read, or null for the narrator. A short "she says" between two lines doesn't take her face away. */
export function useOnScreen(): string | null {
  const speaker = useNarrator((s) => s.speaker);
  const aside = useNarrator((s) => s.saying !== null && s.saying.length < SHORT);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    if (speaker || !aside) setLast(speaker);
  }, [speaker, aside]);
  return speaker ?? (aside ? last : null);
}
