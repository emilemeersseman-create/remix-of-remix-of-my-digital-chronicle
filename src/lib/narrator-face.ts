import { useSyncExternalStore } from "react";
import { browserDb } from "./browser-db";
import type { Mouth } from "./talking-photo";

/**
 * The narrator's face: the app's own drawing, a face the AI made up, or a
 * picture the player chose, which must not show a real person. A picture speaks
 * once the app knows where its lips are.
 */
export type NarratorFace =
  | { kind: "drawn" }
  | { kind: "painted"; image: string; mouth: Mouth }
  | { kind: "photo"; image: string; mouth?: Mouth };

const KEY = "narratorFace";
const DRAWN: NarratorFace = { kind: "drawn" };

let face: NarratorFace = DRAWN;
let started = false;
const listeners = new Set<() => void>();

function show(next: NarratorFace) {
  face = next;
  for (const l of listeners) l();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  browserDb
    .get("settings", KEY)
    .then((saved) => {
      if (saved && face === DRAWN) show(saved as NarratorFace);
    })
    .catch((e) => console.error("the narrator's face could not be loaded:", e));
}

/** Show this face from now on, and remember it in this browser. */
export async function setNarratorFace(next: NarratorFace): Promise<void> {
  show(next);
  await browserDb.put("settings", KEY, next);
}

export function useNarratorFace(): NarratorFace {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      start();
      return () => {
        listeners.delete(l);
      };
    },
    () => face,
    () => DRAWN,
  );
}
