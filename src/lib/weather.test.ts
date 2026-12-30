import { expect, test } from "bun:test";
import { readLight, readPlace, sceneOf } from "./scene";
import { soundscapeOf } from "./soundscape";
import { emptyWorld } from "./types";

const at = (...replies: string[]) =>
  sceneOf({
    setup: { era: "1890", setting: "" },
    world: emptyWorld(),
    messages: replies.map((content, i) => ({ id: `${i}`, role: "assistant", content, ts: 0 })),
  } as never);
const ledger = (time: string) => `\n\n---\n- **Location**: Quay, Antwerp\n- **Time**: ${time}`;

test("the weather is read in English and Dutch, and not from figures of speech", () => {
  for (const [text, weather] of [
    ["Rain hits the glass.", "rain"],
    ["It drizzles, and she pulls up her hood.", "rain"],
    ["De regen tikt tegen het raam.", "rain"],
    ["Het onweert boven de haven, en de regen valt schuin.", "storm"],
    ["Lightning flashes over the roofs. The rain gets worse.", "storm"],
    ["Snowflakes settle on his coat.", "snow"],
    ["Mist hangt boven het water.", "fog"],
    ["The rain has stopped.", "clear"],
    ["De regen is opgehouden.", "clear"],
    ["No rain today, thank God.", "clear"],
    ["A rain of blows, a thunder of hooves, and his raincoat tears.", "clear"],
    ["It rained all night, but now the sky is a clear blue sky.", "clear"],
    ["Nothing in particular.", "clear"],
  ] as const)
    expect([text, at(text).weather]).toEqual([text, weather]);
});

test("the weather lasts for as long as it is the same part of the day", () => {
  const quiet = (time: string) => `They talk.${ledger(time)}`;
  const start = `Rain pours down.${ledger("9:10 PM")}`;
  expect(at(start, ...Array(6).fill(quiet("10:30 PM"))).weather).toBe("rain");
  expect(at(start, quiet("8:00 AM"), quiet("8:10 AM"), quiet("8:20 AM")).weather).toBe("clear");
  // The newest word on it counts.
  expect(at(start, `The rain stops.${ledger("9:40 PM")}`, quiet("10 PM")).weather).toBe("clear");
  // Replies in a conversation have no time of their own.
  expect(at(start, ...Array(5).fill("\"Yes,\" she says.")).weather).toBe("rain");
});

test("Dutch places and times are understood", () => {
  expect(readPlace("Vismarkt, Antwerpen", false)).toBe("town");
  expect(readPlace("De haven, Antwerpen", false)).toBe("harbour");
  expect(readPlace("Slaapkamer, Gent", true)).toBe("indoors");
  expect(readPlace("Boerderij bij Ieper", false)).toBe("country");
  expect(readLight("dinsdagavond")).toBe("evening");
  expect(readLight("'s nachts")).toBe("night");
  expect(readLight("vroege ochtend")).toBe("morning");
  expect(at("De avond ruikt naar haring.").light).toBe("evening");
});

test("birds sing in the morning, and night and storm have sounds of their own", () => {
  const base = { where: "Square", place: "town", light: "morning", weather: "clear", modern: false } as const;
  expect(soundscapeOf(base).birds).toBeGreaterThan(0);
  expect(soundscapeOf({ ...base, light: "day" }).birds).toBeUndefined();
  expect(soundscapeOf({ ...base, weather: "rain" }).birds).toBeUndefined();
  expect(soundscapeOf({ ...base, place: "forest", light: "night" }).owl).toBeGreaterThan(0);
  const storm = soundscapeOf({ ...base, weather: "storm" });
  expect([storm.rain, storm.thunder].every((loud) => loud! > 0)).toBe(true);
  expect(soundscapeOf({ ...base, where: "Study", place: "indoors", weather: "storm" }).rainOnWindow).toBeGreaterThan(0);
});
