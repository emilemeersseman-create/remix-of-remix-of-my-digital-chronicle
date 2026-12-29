export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
export const STORY_MODEL = "google/gemini-3-flash-preview";

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
}

/** Write what a call used to the server log, without any of the story. */
export function logUsage(call: string, reply: { usage?: Usage } | undefined) {
  const u = reply?.usage;
  if (!u) return console.info(`AI use, ${call}: not reported`);
  const cached = u.prompt_tokens_details?.cached_tokens ?? 0;
  const thinking = u.completion_tokens_details?.reasoning_tokens;
  console.info(
    `AI use, ${call}: ${u.prompt_tokens ?? "?"} in (${cached} cached), ${u.completion_tokens ?? "?"} out${thinking === undefined ? "" : ` (${thinking} thinking)`}`,
  );
}

/** Send a request with little thinking, or as usual if the gateway does not take that setting. */
export async function withLowEffort(
  send: (extra: { reasoning_effort?: "low" }) => Promise<Response>,
): Promise<Response> {
  const res = await send({ reasoning_effort: "low" });
  if (res.status !== 400) return res;
  console.warn("AI use: low reasoning effort was refused, sending again without it");
  return send({});
}

/**
 * The newest action with everything that changes from turn to turn in front of
 * it. Kept out of the first part of the prompt, which is cheaper when it stays the same.
 */
export function withTurnNotes(notes: string, action: string): string {
  return `[NOTES FROM THE APP FOR YOU, THE STORYTELLER. These are not the player's words, and nobody in the story hears them.]

${notes}

[END OF THE NOTES. The player's own message follows.]

${action}`;
}
