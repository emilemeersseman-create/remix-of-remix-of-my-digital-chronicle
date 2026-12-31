import { useSyncExternalStore } from "react";
import { createMiddleware } from "@tanstack/react-start";

/** Tells the server which AI the player chose for the story. */
export const CHOICE_HEADER = "x-story-ai";
const SAVED = "story-ai";

/** "google" and "openrouter" use the player's own keys. Without a Google key on the server, Lovable is used instead. */
export type StoryAi = "google" | "openrouter" | "lovable";

const listeners = new Set<() => void>();
let current: StoryAi | undefined;

function read(): StoryAi {
  if (typeof window === "undefined") return "google";
  try {
    const saved = localStorage.getItem(SAVED);
    current ??= saved === "lovable" || saved === "openrouter" ? saved : "google";
  } catch {
    current ??= "google";
  }
  return current;
}

export function chooseStoryAi(choice: StoryAi) {
  current = choice;
  try {
    localStorage.setItem(SAVED, choice);
  } catch {
    // Not saved, but it holds until the page is reloaded.
  }
  listeners.forEach((l) => l());
}

export function useStoryAi(): StoryAi {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "google",
  );
}

/** Sends the choice along with every call to the server. */
export const sendStoryChoice = createMiddleware({ type: "function" }).client(({ next }) =>
  next({ headers: { [CHOICE_HEADER]: read() } }),
);
