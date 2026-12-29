import { getRequestHeader } from "@tanstack/react-start/server";
import { CHOICE_HEADER } from "./story-choice";

export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
export const STORY_MODEL = "google/gemini-3-flash-preview";

/** Google itself, with the player's own key. It takes the same requests as Lovable's gateway. */
const GOOGLE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GOOGLE_STORY_MODEL = "gemini-3-flash-preview";

/** The player's own Google key: a secret in Lovable, never in the code or the browser. */
export function googleKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

/** True when this request goes to Google: there is a key, and the player did not choose Lovable. */
export function usesGoogle(): boolean {
  if (!googleKey()) return false;
  try {
    return getRequestHeader(CHOICE_HEADER) !== "lovable";
  } catch {
    return true; // Not inside a request, as in the tests.
  }
}

/** Every message for the player about Google starts with this word, so the screens show it as it is. */
export function googleProblem(status: number, body: string): string {
  const switchTo = 'or choose Lovable under "AI" at the top';
  if (status === 429)
    return /per_?day/i.test(body)
      ? `Google's limit for today is used up. Go on tomorrow, ${switchTo}.`
      : `Google's limit is reached for now. Wait a minute and try again, ${switchTo}.`;
  if (status === 401 || status === 403 || /api.?key/i.test(body))
    return `Google did not accept your key. Check the secret GEMINI_API_KEY in Lovable, ${switchTo}.`;
  if (status >= 500)
    return `Google's AI is too busy right now. Try again in a moment, ${switchTo}.`;
  return `Google's AI refused the request (error ${status}). Try again, ${switchTo}.`;
}

/** Google answered, but without any text. */
export const GOOGLE_SILENT =
  'Google\'s AI gave no answer, perhaps because its filter stopped it. Try other words, or choose Lovable under "AI" at the top.';

/**
 * Ask the story AI for words: Google with the player's own key, or Lovable.
 * It never goes from one to the other by itself, because Lovable costs credits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function askStory(call: string, body: object, { low = false } = {}): Promise<any> {
  const google = usesGoogle();
  const key = google ? googleKey() : process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY not configured");
  const send = (extra: object) =>
    fetch(google ? GOOGLE_URL : GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: google ? GOOGLE_STORY_MODEL : STORY_MODEL, ...body, ...extra }),
    });
  const res = await (low ? withLowEffort(send) : send({}));
  if (!res.ok && google) {
    const reason = await res.text();
    console.error(`Google, ${call}:`, res.status, reason.slice(0, 500));
    throw new Error(googleProblem(res.status, reason));
  }
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
  if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);
  let json;
  try {
    json = JSON.parse(await res.text());
  } catch {
    throw new Error("STALE_BUILD");
  }
  logUsage(google ? `${call} (own key)` : call, json);
  return json;
}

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
