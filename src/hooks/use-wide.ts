import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1024px)";

/** Whether there is room for a column beside the story. */
export const useWide = (): boolean =>
  useSyncExternalStore(
    (l) => {
      const media = window.matchMedia(QUERY);
      media.addEventListener("change", l);
      return () => media.removeEventListener("change", l);
    },
    () => window.matchMedia(QUERY).matches,
    () => true,
  );
