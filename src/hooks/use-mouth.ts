import { useEffect, useRef } from "react";
import { narrator, useNarrator } from "@/lib/narrator";

/** Call `draw` with how far the narrator's mouth is open, for as long as she speaks. */
export function useMouth(draw: (open: number) => void) {
  const speaking = useNarrator((s) => s.speakingId !== null);
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    if (!speaking || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let shown = 0;
    let frame = requestAnimationFrame(function step() {
      // Lips have some weight: they follow the voice instead of jumping.
      shown += (narrator.mouth() - shown) * 0.4;
      latest.current(shown);
      frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      latest.current(0);
    };
  }, [speaking]);
}
