import { afterEach, expect, test } from "bun:test";

interface Said {
  text: string;
  voice: string;
  speaker?: string | null;
  volume?: number;
}
const said: Said[] = [];
/** What happens to each utterance in turn: an error, silence, or (when used up) normal speech. */
let trouble: (string | null)[] = [];

class Utterance {
  voice!: { name: string };
  volume = 1;
  onstart?: () => void;
  onend?: () => void;
  onboundary?: (e: { name: string; charIndex: number }) => void;
  onerror?: (e: { error: string }) => void;
  constructor(public text: string) {}
}
let waiting: Utterance[] = [];
let busy = false;
function next() {
  const u = waiting[0];
  if (!u || busy) return;
  busy = true;
  setTimeout(() => {
    if (waiting[0] !== u) return;
    const error = trouble.shift();
    if (error) {
      const [when, code] = error.split(":");
      if (when === "late") {
        u.onstart?.();
        u.onboundary?.({ name: "word", charIndex: u.text.indexOf(" ") + 1 });
      }
      u.onerror?.({ error: code });
      return;
    }
    u.onstart?.();
    said.push({ text: u.text, voice: u.voice.name, speaker: narratorState().speaker, volume: u.volume });
    u.onend?.();
    waiting.shift();
    busy = false;
    next();
  }, 1);
}
const voice = (name: string, localService: boolean) => ({ name, localService, lang: "en-US" });
const speechSynthesis = {
  speaking: false,
  getVoices: () => [
    voice("Microsoft Ava Online (Natural) - English (United States)", false),
    voice("Microsoft Aria Online (Natural) - English (United States)", false),
    voice("Microsoft Zira - English (United States)", true),
  ],
  cancel() {
    waiting = [];
    busy = false;
  },
  speak(u: Utterance) {
    waiting.push(u);
    next();
  },
};
Object.assign(globalThis, { window: { speechSynthesis }, SpeechSynthesisUtterance: Utterance });
const { narrator, narratorState, onNarrator } = await import("./narrator");

const TEXT = "The rain fell on the quay.\nClara waited at the door.\nNobody came.";
async function read() {
  said.length = 0;
  await narrator.play("m", TEXT);
  for (let i = 0; i < 800 && narratorState().speakingId; i++)
    await new Promise((r) => setTimeout(r, 5));
}
afterEach(() => {
  narrator.stop();
  trouble = [];
  delete (globalThis as { window?: unknown }).window;
  Object.assign(globalThis, { window: { speechSynthesis } });
});

test("a voice that fails once goes on where it stopped", async () => {
  trouble = [null, "late:synthesis-failed"];
  await read();
  expect(narratorState().error).toBeNull();
  expect(said.map((s) => s.text)).toEqual([
    "The rain fell on the quay.",
    "waited at the door.",
    "Nobody came.",
  ]);
  expect(new Set(said.map((s) => s.voice)).size).toBe(1);
});

test("a voice that keeps failing is replaced, and only then is there a message", async () => {
  trouble = ["early:network", "early:network", "early:network"];
  await read();
  expect(narratorState().error).toBeNull();
  expect(said).toHaveLength(3);
  expect(said[0].voice).not.toContain("Ava");
  trouble = Array(9).fill("early:network");
  await read();
  expect(narratorState().error?.text).toContain("network");
  expect(narratorState().speakingId).toBeNull();
}, 20000);

test("a browser that blocks sound is not asked again", async () => {
  trouble = ["early:not-allowed"];
  await read();
  expect(narratorState().error?.text).toContain("blocked");
  expect(said).toHaveLength(0);
});

test("characters say their own lines, unless that is switched off", async () => {
  narrator.castWith({
    roles: (speakers) => speakers.map((s) => ({ name: s.name, gender: "woman" })),
    fullName: (name) => name,
  });
  const text = 'She sighs. "Not again," she says.';
  const play = async () => {
    said.length = 0;
    await narrator.play("m", text, [{ at: 11, name: "Clara" }]);
    for (let i = 0; i < 200 && narratorState().speakingId; i++) await new Promise((r) => setTimeout(r, 5));
  };
  await play();
  expect(said.map((s) => s.speaker)).toEqual([null, "Clara", null]);
  expect(said[1].voice).not.toBe(said[0].voice);
  expect(said[2].voice).toBe(said[0].voice);
  narrator.configure({ cast: false });
  await play();
  expect(said).toHaveLength(1);
  narrator.configure({ cast: true });
  narrator.castWith(null);
});

test("a character who narrates uses the chosen voice, and another one when it is missing", async () => {
  const [ava, aria] = speechSynthesis.getVoices().map((v) => v.name);
  narrator.speakAs("woman", aria);
  await read();
  expect(new Set(said.map((s) => s.voice))).toEqual(new Set([aria]));
  narrator.speakAs("woman", "A voice that is not here now");
  await read();
  expect(new Set(said.map((s) => s.voice))).toEqual(new Set([ava]));
  narrator.speakAs("woman");
});

test("a voice that is tried out is heard, also when a character narrates in another one", async () => {
  const [ava, aria] = speechSynthesis.getVoices();
  narrator.speakAs("woman", ava.name);
  expect(narratorState().reader).toEqual({ gender: "woman", voice: ava.name });
  said.length = 0;
  narrator.sample(aria as SpeechSynthesisVoice, "You again.");
  for (let i = 0; i < 200 && narratorState().speakingId; i++) await new Promise((r) => setTimeout(r, 5));
  expect(said.map((s) => s.voice)).toEqual([aria.name]);
  narrator.speakAs("woman");
});

test("when an own voice does not answer, another voice reads the whole text", async () => {
  const realFetch = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = (async (url: string) => {
    if (url.endsWith("/voices"))
      return Response.json({ voices: [{ id: "test", name: "Test Voice", languages: ["en"] }] });
    asked++;
    throw new Error("closed");
  }) as unknown as typeof fetch;
  try {
    await narrator.useOwn(true);
    expect(narratorState().ownStatus).toBe("ready");
    expect(narratorState().voice).toBe("Test Voice");
    await read();
    expect(asked).toBeGreaterThan(0);
    expect(narratorState().error).toBeNull();
    expect(said.map((s) => s.text)).toEqual(TEXT.split("\n"));
    expect(said.every((s) => s.voice.startsWith("Microsoft"))).toBe(true);
  } finally {
    await narrator.useOwn(false);
    narrator.configure({ voice: null });
    globalThis.fetch = realFetch;
  }
});

test("a whispered line is softer and a shouted one louder, also when the narrator reads everything", async () => {
  const text = 'She whispers "come in." He sits. "No!" he shouts.';
  const speakers = [{ at: 13, name: "Clara" }, { at: 32, name: "Joost" }];
  const volumes = async () => {
    said.length = 0;
    await narrator.play("m", text, speakers);
    for (let i = 0; i < 200 && narratorState().speakingId; i++) await new Promise((r) => setTimeout(r, 5));
    return said.map((s) => s.volume!);
  };
  narrator.configure({ cast: false });
  const [a, whisper, b, shout, c] = await volumes();
  expect([a, b, c]).toEqual([a, a, a]);
  expect(whisper).toBeLessThan(a);
  expect(shout).toBeGreaterThan(a);
  narrator.configure({ acted: false });
  expect(await volumes()).toHaveLength(1);
  narrator.configure({ cast: true, acted: true });
});

test("the feeling in what is heard is known while it is heard", async () => {
  const text = 'Clara weeps in the hall.\n\n"Get out!" she shouts.\n\nThe door closes.';
  const heard: unknown[] = [];
  const stop = onNarrator(() => heard.push(narratorState().feeling));
  await narrator.play("m", text, [{ at: text.indexOf('"'), name: "Clara" }]);
  for (let i = 0; i < 800 && narratorState().speakingId; i++)
    await new Promise((r) => setTimeout(r, 5));
  stop();
  expect(heard.filter((f, i) => f !== heard[i - 1])).toEqual([null, "sad", "angry", null]);
});
