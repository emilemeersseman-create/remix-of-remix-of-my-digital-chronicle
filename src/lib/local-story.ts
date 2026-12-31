import {
  formSchema,
  joinReply,
  onlyStory,
  withoutPlayerLines,
  type LocalForm,
  type LocalPrompt,
} from "./local-prompt";

// The story written by a model on the player's own computer, in the program
// Locally Uncensored. Only the browser can reach it, and only after the player
// has added this app's address in that program. Its key opens nothing but that
// program, so it stays in this browser: never send it to the server.

const SERVER = "http://127.0.0.1:8129/v1";
const KEY = "local-ai-key";
const MODEL = "local-ai-model";
/** Letters to send at most. The program reads about 8,000 tokens by default, with the reply included. */
const ROOM = 20_000;
/** The start of the chat moves in steps, so the program can reuse what it read the turn before. */
const STEP = 4;
const LONGEST_STORY = 700;
const LONGEST_FORM = 500;
/** Where the story ends when the model goes on to a ledger or a list by itself. */
const STOP = ["\n---", "\n**Location", "\n**Ledger", "What will you do"];

type Message = { role: string; content: string };

function saved(name: string): string {
  try {
    return localStorage.getItem(name) ?? "";
  } catch {
    return "";
  }
}

export const localSettings = () => ({ key: saved(KEY), model: saved(MODEL) });

export function saveLocal(settings: { key?: string; model?: string }) {
  try {
    if (settings.key !== undefined) localStorage.setItem(KEY, settings.key.trim());
    if (settings.model !== undefined) localStorage.setItem(MODEL, settings.model);
  } catch {
    // Not saved: asked again next time.
  }
}

/** Leave out the oldest messages when there are too many for a small model. What happened stays in the summary. */
export function fitLocal(messages: Message[], room = ROOM): Message[] {
  const [system, ...chat] = messages;
  const size = (list: Message[]) =>
    list.reduce((n, m) => n + m.content.length, system.content.length);
  let from = 0;
  while (from + STEP < chat.length && size(chat.slice(from)) > room) from += STEP;
  return [system, ...chat.slice(from)];
}

/** Why the model on this computer did not answer, in words for the player. */
export function localProblem(status: number, body: string): string {
  if (status === 401)
    return 'Your own model did not accept the key. Copy the API key from Locally Uncensored again, under "AI" at the top.';
  if (status === 404) return 'Your own model was not found. Choose it again under "AI" at the top.';
  if (/context/i.test(body))
    return 'The story is too long for your own model. Set a larger context length in Locally Uncensored, or choose another AI under "AI" at the top.';
  if (status === 503)
    return "Your own model is still busy with something else. Wait a moment and try again.";
  return `Your own model could not answer (error ${status}). Look in Locally Uncensored if it runs, then try again.`;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const { key } = localSettings();
  if (!key)
    throw new Error('Your own model needs its key first. Fill it in under "AI" at the top.');
  let res: Response;
  try {
    res = await fetch(SERVER + path, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    });
  } catch {
    throw new Error(
      "Your own model can't be reached. Start Locally Uncensored and its Local API, check that this app's address is filled in there, and allow it when your browser asks.",
    );
  }
  if (!res.ok) throw new Error(localProblem(res.status, await res.text()));
  return res;
}

/** The models the program offers. */
export async function localModels(): Promise<string[]> {
  const { data } = (await (await call("/models")).json()) as { data?: { id: string }[] };
  return (data ?? []).map((m) => m.id);
}

/** Have the model on this computer answer. It comes in small pieces, so a slow one doesn't time out. */
export async function askLocal(messages: Message[], extra: object = {}): Promise<string> {
  let { model } = localSettings();
  if (!model) {
    model = (await localModels())[0] ?? "";
    if (!model) throw new Error("Locally Uncensored has no model ready. Choose one there first.");
  }
  const res = await call("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model,
      messages: fitLocal(messages),
      stream: true,
      max_tokens: LONGEST_STORY,
      ...extra,
    }),
  });
  let text = "";
  let failed = "";
  let rest = "";
  /** Each piece is a line that starts with "data:". A line can arrive in parts. */
  const read = (part: string) => {
    const lines = (rest + part).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, "").trim();
      if (!line.startsWith("data:") || data === "[DONE]") continue;
      const piece = JSON.parse(data);
      if (piece.error) failed = JSON.stringify(piece.error);
      text += piece.choices?.[0]?.delta?.content ?? "";
    }
  };
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read())
      read(decoder.decode(part.value, { stream: true }));
  } catch {
    throw new Error(
      "Your own model stopped halfway. Look in Locally Uncensored if it still runs, then try again.",
    );
  }
  if (failed) throw new Error(localProblem(500, failed));
  if (!text.trim())
    throw new Error(
      'Your own model gave no answer. Try again, or choose another AI under "AI" at the top.',
    );
  return text;
}

/** Have the form filled in. Null when that fails: the story is kept, only without its extras. */
async function fillForm(messages: Message[], ledger: LocalPrompt["ledger"]) {
  try {
    const answer = await askLocal(messages, {
      max_tokens: LONGEST_FORM,
      temperature: 0.4,
      response_format: {
        type: "json_schema",
        json_schema: { name: "scene", strict: true, schema: formSchema(ledger) },
      },
    });
    const json = answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1);
    return JSON.parse(json) as LocalForm;
  } catch (e) {
    console.error("the ledger and suggestions of your own model failed:", e);
    return null;
  }
}

/** A whole reply from the model on this computer: first the story, then the ledger and suggestions. */
export async function tellLocal(prompt: LocalPrompt): Promise<string> {
  const told = await askLocal(prompt.messages, { stop: STOP });
  const story = withoutPlayerLines(onlyStory(told) || told.trim(), prompt.action);
  const form = await fillForm(
    [
      ...prompt.messages,
      { role: "assistant", content: story },
      { role: "user", content: prompt.form },
    ],
    prompt.ledger,
  );
  return joinReply(story, prompt, form);
}
