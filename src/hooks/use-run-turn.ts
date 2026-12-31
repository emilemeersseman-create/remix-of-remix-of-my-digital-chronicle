import { useServerFn } from "@tanstack/react-start";
import { playTurn, prepareTurn } from "@/lib/chronicle.functions";
import { askLocal } from "@/lib/local-story";
import { storyAiNow } from "@/lib/story-choice";

/** Plays a turn with the AI the player chose: through the server, or with a model on this computer. */
export function useRunTurn(): typeof playTurn {
  const play = useServerFn(playTurn);
  const prepare = useServerFn(prepareTurn);
  return (async (turn: Parameters<typeof playTurn>[0]) => {
    if (storyAiNow() !== "local") return play(turn);
    const { messages } = await prepare(turn);
    return { narration: await askLocal(messages) };
  }) as typeof playTurn;
}
