import { afterEach, expect, test } from "bun:test";
import { askStory, googleProblem } from "./gateway";

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
  delete process.env.GEMINI_API_KEY;
});

function answer(...replies: Response[]) {
  const sent: { url: string; key: string; model: string; effort?: string }[] = [];
  globalThis.fetch = (async (
    url: string,
    init: { body: string; headers: Record<string, string> },
  ) => {
    const body = JSON.parse(init.body);
    sent.push({
      url: new URL(url).host,
      key: init.headers.Authorization,
      model: body.model,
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
  const sent = answer(
    Response.json({ ok: 1 }),
    new Response("GenerateRequestsPerDayPerProjectPerModel", { status: 429 }),
  );
  await askStory("test", { messages: [] });
  await expect(askStory("test", { messages: [] })).rejects.toThrow("limit for today");
  expect(sent.map((s) => [s.url, s.key, s.model])).toEqual(
    Array(2).fill([
      "generativelanguage.googleapis.com",
      "Bearer own-key",
      "gemini-3-flash-preview",
    ]),
  );
});

test("every Google problem starts with a word the screens recognise", () => {
  for (const status of [400, 401, 403, 404, 429, 503])
    expect(googleProblem(status, "")).toStartWith("Google");
  expect(googleProblem(400, "API key not valid.")).toContain("did not accept your key");
});
