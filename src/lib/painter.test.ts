import { afterEach, expect, test } from "bun:test";
import { paint, painterPrompt } from "./painter";

process.env.LOVABLE_API_KEY = "k";
delete process.env.GEMINI_API_KEY;
const real = globalThis.fetch;
afterEach(() => void (globalThis.fetch = real));

test("an ordinary scene does not bring up nakedness", () => {
  expect(painterPrompt("Clara pours the tea.")).not.toMatch(/naked|nude|underwear/i);
  expect(painterPrompt("A naked man runs by.")).toContain("underwear");
  expect(painterPrompt("A naked man runs by.", [], true)).not.toContain("underwear");
});

function answers(accept: (prompt: string) => boolean, credits = { first: true, second: true }) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    const prompt = body.prompt ?? JSON.stringify(body.messages);
    if (String(url).endsWith("images/generations")) {
      calls.push("first");
      if (!credits.first) return new Response("", { status: 402 });
      return accept(prompt) ? Response.json({ data: [{ b64_json: "AAAA" }] }) : new Response("no", { status: 400 });
    }
    if (body.modalities) {
      calls.push("second");
      if (!credits.second) return new Response("", { status: 402 });
      return Response.json({ choices: [{ message: { content: "no" } }] });
    }
    calls.push("words");
    return Response.json({ choices: [{ message: { content: "A bar with a portrait of a lady in velvet." } }] });
  }) as never;
  return calls;
}

test("a scene that both models decline is painted in a milder version", async () => {
  const calls = answers((p) => p.includes("lady in velvet"));
  expect(await paint("A naked woman in a painting.", "k")).toMatchObject({ milder: 1, second: false });
  expect(calls).toEqual(["first", "second", "words", "first"]);
});

test("a scene that is accepted is not changed, and refusing twice ends it", async () => {
  let calls = answers(() => true);
  expect((await paint("A bar.", "k")).milder).toBe(0);
  expect(calls).toEqual(["first"]);
  calls = answers(() => false);
  await expect(paint("A bar.", "k")).rejects.toThrow("Neither image model");
  expect(calls).toHaveLength(14);
});

test("without credits for the second model, the first goes on with the milder versions", async () => {
  let calls = answers((p) => p.includes("lady in velvet"), { first: true, second: false });
  expect(await paint("A naked woman in a painting.", "k")).toMatchObject({ milder: 1, second: false });
  expect(calls).toEqual(["first", "second", "words", "first"]);
  calls = answers(() => false, { first: true, second: false });
  await expect(paint("A bar.", "k")).rejects.toThrow("PAYMENT_REQUIRED");
  expect(calls.filter((c) => c === "second")).toHaveLength(1);
  expect(calls.filter((c) => c === "first")).toHaveLength(5);
  calls = answers(() => true, { first: false, second: false });
  await expect(paint("A bar.", "k")).rejects.toThrow("PAYMENT_REQUIRED");
  expect(calls).toEqual(["first"]);
});
