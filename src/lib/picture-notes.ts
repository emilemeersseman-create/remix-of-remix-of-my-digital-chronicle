import type { Campaign, ChatMessage, Picture } from "./types";

/** Older pictures described per turn when they have no description yet. */
const CATCH_UP = 4;

/** Message text as the AI reads it: the player's words plus what their pictures showed. */
export function contentForAI(m: Pick<ChatMessage, "content" | "pictures">): string {
  const shown = (m.pictures ?? []).map((p) =>
    p.description ? `[Picture attached by the player: ${p.description}]` : "[Picture attached by the player, not described yet]",
  );
  return [m.content || (shown.length ? "I show a picture." : ""), ...shown].filter(Boolean).join("\n\n");
}

/** Pictures still lacking a description: all from the newest message, then the latest older ones. */
export function picturesToDescribe(all: Picture[], newest: Picture[]): Picture[] {
  const older = all.filter((p) => !p.description && !newest.includes(p)).slice(-CATCH_UP);
  return [...older, ...newest.filter((p) => !p.description)];
}

/**
 * What earlier pictures showed, for pictures whose message is no longer sent
 * word for word. Without this the AI would forget them once they are summarized.
 */
export function earlierPictureNotes(
  messages: Campaign["messages"],
  firstSentIndex: number,
  setupPictures: Picture[] = [],
): string[] {
  const fromSetup = setupPictures
    // A picture of a person or a secret is described on their own entry.
    .filter((p) => p.description && !p.target)
    .map((p) => `Chosen at the start${p.about ? `, about ${p.about}` : " for this campaign"}: ${p.description}`);
  const fromChat = messages.slice(0, firstSentIndex).flatMap((m) =>
    (m.pictures ?? [])
      .filter((p) => p.description)
      .map((p) => (m.content ? `With the words "${m.content.slice(0, 200)}": ${p.description}` : p.description!)),
  );
  return [...fromSetup, ...fromChat.slice(-30)];
}
