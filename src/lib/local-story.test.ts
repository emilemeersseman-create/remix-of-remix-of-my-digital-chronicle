import { afterEach, expect, test } from "bun:test";
import { askLocal, fitLocal, localProblem, saveLocal } from "./local-story";

const real = globalThis.fetch;
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  },
});
afterEach(() => {
  globalThis.fetch = real;
  store.clear();
});

const say = (n: number, letters: number) =>
  Array.from({ length: n }, (_, i) => ({
    role: i % 2 ? "user" : "assistant",
    content: `${i}`.padEnd(letters),
  }));

test("old messages are left out in steps, never the rules or the newest action", () => {
  const all = [{ role: "system", content: "rules" }, ...say(11, 100)];
  expect(fitLocal(all, 5000)).toEqual(all);
  const cut = fitLocal(all, 800);
  expect(cut[0]).toEqual(all[0]);
  expect(cut).toHaveLength(8);
  expect(fitLocal(all, 1).at(-1)).toEqual(all.at(-1)!);
});

test("a reply in pieces becomes one text", async () => {
  saveLocal({ key: " k ", model: "lu/qwen" });
  let asked: { url: string; key: string; model: string } | undefined;
  globalThis.fetch = (async (
    url: string,
    init: { body: string; headers: Record<string, string> },
  ) => {
    asked = { url, key: init.headers.Authorization, model: JSON.parse(init.body).model };
    const line = (content: string) =>
      `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
    const bytes = new TextEncoder().encode(
      line("Een café") + line(" in Gent.") + "data: [DONE]\n\n",
    );
    return new Response(
      new ReadableStream({
        start(c) {
          for (const b of bytes) c.enqueue(new Uint8Array([b]));
          c.close();
        },
      }),
    );
  }) as never;
  expect(
    await askLocal([
      { role: "system", content: "" },
      { role: "user", content: "hi" },
    ]),
  ).toBe("Een café in Gent.");
  expect(asked).toEqual({
    url: "http://127.0.0.1:8129/v1/chat/completions",
    key: "Bearer k",
    model: "lu/qwen",
  });
});

test("problems are told in words", async () => {
  await expect(askLocal([])).rejects.toThrow("needs its key");
  saveLocal({ key: "k", model: "m" });
  globalThis.fetch = (async () => {
    throw new TypeError("Failed to fetch");
  }) as never;
  await expect(askLocal([{ role: "system", content: "" }])).rejects.toThrow("can't be reached");
  expect(localProblem(400, "request exceeds the available context size")).toContain("too long");
});
