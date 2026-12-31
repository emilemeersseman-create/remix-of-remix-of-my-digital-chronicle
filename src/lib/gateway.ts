import { getRequestHeader } from "@tanstack/react-start/server";
import { CHOICE_HEADER, type StoryAi } from "./story-choice";

export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
export const STORY_MODEL = "google/gemini-3-flash-preview";

/** Google itself, with the player's own key. It takes the same requests as Lovable's gateway. */
const GOOGLE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
/**
 * Google counts its free limit for each model on its own, so when one is used up or busy the next
 * steps in. The last one is lighter, with a much higher limit per day.
 */
export const GOOGLE_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
];

/** OpenRouter, with the player's own key. It takes the same requests too. */
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
/**
 * Free models only: every name must end in ":free", or a story could cost money. The next one steps in
 * when one is busy or gone. All can fill in the record. The first two see pictures, but share one host
 * and are often busy together, so the third runs elsewhere. OpenRouter skips hosts that train on what
 * is sent, unless the player allows that in the privacy settings there.
 */
export const OPENROUTER_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "prime-intellect/intellect-4:free",
];

/** The player's own Google key: a secret in Lovable, never in the code or the browser. */
export function googleKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

/** The player's own OpenRouter key, kept the same way. */
export function openRouterKey(): string {
  return process.env.OPENROUTER_API_KEY?.trim() ?? "";
}

/**
 * Who answers this request: what the player chose, or Lovable when Google was meant but has no key.
 * OpenRouter is only used when chosen, and without its key it says so instead of spending credits.
 * A model on the player's computer only writes the story (`local-story.ts`). The rest comes here, and
 * goes to one of the player's own keys.
 */
export function storyAi(): Exclude<StoryAi, "local"> {
  let choice: string | undefined;
  try {
    choice = getRequestHeader(CHOICE_HEADER);
  } catch {
    // Not inside a request, as in the tests.
  }
  if (choice === "openrouter") return "openrouter";
  if (choice === "local") return googleKey() ? "google" : "openrouter";
  return choice !== "lovable" && googleKey() ? "google" : "lovable";
}

/** Every message for the player about Google starts with this word, so the screens show it as it is (`ai-errors.ts`). */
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

/** The same for OpenRouter: every message starts with that word. */
export function openRouterProblem(status: number, body: string): string {
  const switchTo = 'or choose another AI under "AI" at the top';
  if (status === 429)
    return /per-day/i.test(body)
      ? `OpenRouter's free requests for today are used up. Go on tomorrow, ${switchTo}.`
      : `OpenRouter's free models are too busy right now. Wait a minute and try again, ${switchTo}.`;
  if (status === 401)
    return `OpenRouter did not accept your key. Check the secret OPENROUTER_API_KEY in Lovable, ${switchTo}.`;
  if (status === 402)
    return `OpenRouter says your balance there is too low, which also stops free models. Check your credits at openrouter.ai, ${switchTo}.`;
  if (status === 404)
    return /data policy|privacy|guardrail/i.test(body)
      ? `OpenRouter's privacy settings block the free models. Check them at openrouter.ai/settings/privacy, ${switchTo}.`
      : `OpenRouter no longer offers these free models. Ask Claude to pick new ones, ${switchTo}.`;
  if (status === 408 || status >= 500)
    return `OpenRouter's free models don't answer right now. Try again in a moment, ${switchTo}.`;
  return `OpenRouter refused the request (error ${status}). Try again, ${switchTo}.`;
}

/** What to tell the player when their own AI answered without any text. Null for Lovable. */
export function silentProblem(): string | null {
  const ai = storyAi();
  if (ai === "lovable") return null;
  return `${ai === "google" ? "Google's AI" : "OpenRouter"} gave no answer, perhaps because a filter stopped it. Try other words, or choose another AI under "AI" at the top.`;
}

/**
 * Ask the story AI for words: Google or OpenRouter with the player's own key, or Lovable.
 * It never goes from one to the other by itself, because Lovable costs credits.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function askStory(call: string, body: object, { low = false } = {}): Promise<any> {
  const ai = storyAi();
  const { url, key, models, problem } = {
    google: {
      url: GOOGLE_URL,
      key: googleKey(),
      models: GOOGLE_MODELS.map((model): object => ({ model })),
      problem: googleProblem,
    },
    openrouter: {
      url: OPENROUTER_URL,
      key: openRouterKey(),
      models: [{ models: OPENROUTER_MODELS }],
      problem: openRouterProblem,
    },
    lovable: {
      url: GATEWAY_URL,
      key: process.env.LOVABLE_API_KEY,
      models: [{ model: STORY_MODEL }],
      problem: null,
    },
  }[ai];
  if (!key)
    throw new Error(
      ai === "openrouter"
        ? 'OpenRouter has no key yet. Add the secret OPENROUTER_API_KEY in Lovable, or choose another AI under "AI" at the top.'
        : "LOVABLE_API_KEY not configured",
    );
  const ask = (model: object) => (extra: object) =>
    fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...model, ...body, ...extra }),
    });
  let res!: Response;
  for (const [i, model] of models.entries()) {
    const send = ask(model);
    res = await (low ? withLowEffort(send) : send({}));
    if (res.ok || !problem) break;
    const reason = await res.text();
    console.error(`${ai}, ${call}:`, JSON.stringify(model), res.status, reason.slice(0, 500));
    const nextMayWork = res.status === 429 || res.status === 404 || res.status >= 500;
    if (!nextMayWork || i === models.length - 1) throw new Error(problem(res.status, reason));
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
  // OpenRouter can also report a problem inside an answer that looks fine.
  const failed = ai === "openrouter" && (json.error ?? json.choices?.[0]?.error);
  if (failed) {
    console.error(`openrouter, ${call}:`, JSON.stringify(failed).slice(0, 500));
    throw new Error(openRouterProblem(Number(failed.code) || 502, JSON.stringify(failed)));
  }
  logUsage(ai === "lovable" ? call : `${call} (own key, ${json.model ?? ai})`, json);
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
