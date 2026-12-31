import { afterEach, expect, mock, test } from "bun:test";

let choice: string | undefined;
mock.module("@tanstack/react-start/server", () => ({ getRequestHeader: () => choice }));
const {
  GOOGLE_MODELS,
  OPENROUTER_MODELS,
  askStory,
  googleProblem,
  openRouterProblem,
  silentProblem,
} = await import("./gateway");

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  choice = undefined;
});

function answer(...replies: Response[]) {
  const sent: { url: string; key: string; model: string; models?: string[]; effort?: string }[] =
    [];
  globalThis.fetch = (async (
    url: string,
    init: { body: string; headers: Record<string, string> },
  ) => {
    const body = JSON.parse(init.body);
    sent.push({
      url: new URL(url).host,
      key: init.headers.Authorization,
      model: body.model,
      models: body.models,
      effort: body.reasoning_effort,
    });
    return replies.shift()!;
  }) as never;
  return sent;
}

test("without an own key, Lovable is asked as before", async () => {
  process.env.LOVABLE_API_KEY = "lovable-key";
  const sent = answer(Response.json({ ok: 1 }));
  expect(await askStory("test", { messages: [] }, { low: true })).toEqual({ ok: 1 });
  expect(sent).toEqual([
    {
      url: "ai.gateway.lovable.dev",
      key: "Bearer lovable-key",
      model: "google/gemini-3-flash-preview",
      effort: "low",
    },
  ]);
});

test("with an own key, Google is asked, and Lovable never steps in by itself", async () => {
  process.env.LOVABLE_API_KEY = "lovable-key";
  process.env.GEMINI_API_KEY = " own-key\n";
  const usedUp = () => new Response("GenerateRequestsPerDayPerProjectPerModel", { status: 429 });
  const sent = answer(Response.json({ ok: 1 }), usedUp(), usedUp(), usedUp());
  await askStory("test", { messages: [] });
  await expect(askStory("test", { messages: [] })).rejects.toThrow("limit for today");
  expect(sent.map((s) => [s.url, s.key])).toEqual(
    Array(4).fill(["generativelanguage.googleapis.com", "Bearer own-key"]),
  );
  expect(sent.map((s) => s.model)).toEqual([GOOGLE_MODELS[0], ...GOOGLE_MODELS]);
});

test("every Google problem starts with a word the screens recognise", () => {
  for (const status of [400, 401, 403, 404, 429, 503])
    expect(googleProblem(status, "")).toStartWith("Google");
  expect(googleProblem(400, "API key not valid.")).toContain("did not accept your key");
});

test("OpenRouter gets free models only, and only when it was chosen", async () => {
  process.env.LOVABLE_API_KEY = "lovable-key";
  process.env.OPENROUTER_API_KEY = " router-key\n";
  const sent = answer(...[1, 2, 3].map((ok) => Response.json({ ok })));
  await askStory("test", { messages: [] });
  choice = "lovable";
  await askStory("test", { messages: [] });
  choice = "openrouter";
  await askStory("test", { messages: [] }, { low: true });
  expect(sent.map((s) => s.url)).toEqual([
    "ai.gateway.lovable.dev",
    "ai.gateway.lovable.dev",
    "openrouter.ai",
  ]);
  expect(sent[2]).toMatchObject({ key: "Bearer router-key", models: OPENROUTER_MODELS });
  expect(sent[2].model).toBeUndefined();
  for (const model of OPENROUTER_MODELS) expect(model).toEndWith(":free");
  expect(silentProblem()).toStartWith("OpenRouter");
});

test("without its key, OpenRouter says so and nobody else is asked", async () => {
  process.env.LOVABLE_API_KEY = "lovable-key";
  process.env.GEMINI_API_KEY = "own-key";
  choice = "openrouter";
  const sent = answer();
  await expect(askStory("test", { messages: [] })).rejects.toThrow("OpenRouter has no key yet");
  expect(sent).toEqual([]);
});

test("OpenRouter's problems reach the player, also inside an answer that looks fine", async () => {
  process.env.OPENROUTER_API_KEY = "router-key";
  choice = "openrouter";
  answer(
    Response.json(
      { error: { code: 429, message: "Rate limit exceeded: free-models-per-day" } },
      { status: 429 },
    ),
    Response.json({ error: { code: 429, message: "temporarily rate-limited upstream" } }),
    Response.json({ choices: [{ finish_reason: "error", error: { code: 502, message: "down" } }] }),
  );
  const ask = () => askStory("test", { messages: [] });
  await expect(ask()).rejects.toThrow("used up");
  await expect(ask()).rejects.toThrow("too busy");
  await expect(ask()).rejects.toThrow("don't answer");
  for (const status of [400, 401, 402, 403, 404, 408, 429, 503])
    expect(openRouterProblem(status, "")).toStartWith("OpenRouter");
  expect(openRouterProblem(404, "No endpoints found matching your data policy")).toContain(
    "privacy",
  );
});

test("a used up Google model hands over to the next one, a wrong key does not", async () => {
  process.env.GEMINI_API_KEY = "own-key";
  const sent = answer(new Response("PerDay", { status: 429 }), Response.json({ ok: 2 }));
  expect(await askStory("test", { messages: [] })).toEqual({ ok: 2 });
  expect(sent.map((s) => s.model)).toEqual(GOOGLE_MODELS.slice(0, 2));
  const wrong = answer(new Response("API key not valid", { status: 400 }));
  await expect(askStory("test", { messages: [] })).rejects.toThrow("did not accept your key");
  expect(wrong).toHaveLength(1);
});

test("beside a model on this computer, the rest goes to an own key and never to Lovable", async () => {
  process.env.LOVABLE_API_KEY = "lovable-key";
  choice = "local";
  await expect(askStory("test", { messages: [] })).rejects.toThrow("OpenRouter has no key yet");
  process.env.GEMINI_API_KEY = "own-key";
  const sent = answer(Response.json({ ok: 1 }));
  await askStory("test", { messages: [] });
  expect(sent[0].url).toBe("generativelanguage.googleapis.com");
});
