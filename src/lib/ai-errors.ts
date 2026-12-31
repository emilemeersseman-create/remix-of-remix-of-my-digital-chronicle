/** A message about the player's own AI, written for the player by `gateway.ts`. */
export function aboutOwnAi(msg: string): boolean {
  return msg.startsWith("Google") || msg.startsWith("OpenRouter");
}

/** Why an AI call failed, in words for the player. */
export function whyFailed(e: unknown, otherwise: string): string {
  const msg = e instanceof Error ? e.message : "";
  if (msg.includes("RATE_LIMIT"))
    return "That was too quick after the last request. Wait a moment and try again.";
  if (msg.includes("PAYMENT_REQUIRED"))
    return "AI credits exhausted. Add credits in Settings → Workspace → Usage.";
  return msg.startsWith("Neither image model") ||
    msg.startsWith("The image service") ||
    aboutOwnAi(msg)
    ? msg
    : otherwise;
}
