import { expect, test } from "bun:test";
import { moodOf } from "./mood";
import { lightFilter, paintedPlace, placeKey } from "./places";
import { soundscapeOf } from "./soundscape";

test("the mood follows the words on the card", () => {
  for (const [text, mood] of [
    ["Trusts you, but watches the money", "warm"],
    ["polite but wary, thinks the player a fortune hunter", "wary"],
    ["Does not trust you yet", "wary"],
    ["No longer angry, friendly again", "warm"],
    ["Not afraid of you, mostly curious", "neutral"],
    ["Deeply in love, though she hides it", "love"],
    ["Furious about the broken promise", "hostile"],
    ["Vertrouwt je niet", "wary"],
    ["Vertrouwt je, maar niet blindelings", "warm"],
    ["Bang voor je, maar beleefd", "afraid"],
    ["Heeft een hekel, haat je", "hostile"],
    ["Has barely noticed you", "neutral"],
    ["I dislike you", "hostile"],
  ] as const)
    expect([text, moodOf(text)]).toEqual([text, mood]);
  expect(moodOf("")).toBeNull();
});
test("a place is found again under a slightly different name", () => {
  const view = { image: "x", light: "day" } as const;
  const places = { "fish market": view };
  expect(placeKey("The Fish Market, Antwerp")).toBe("fish market");
  expect(paintedPlace({ places }, "Old Fish Market (north side)")).toBe(view);
  expect(paintedPlace({ places }, "Market")).toBeUndefined();
  expect(paintedPlace({}, "Fish market")).toBeUndefined();
  expect(lightFilter("day", "day")).toBeUndefined();
  expect(lightFilter("day", "night")).toContain("brightness(0.42)");
});
test("the sounds fit the place, the hour and the weather", () => {
  const base = { where: "", place: "indoors", light: "day", weather: "clear", modern: false } as const;
  expect(Object.keys(soundscapeOf({ ...base, where: "The Golden Tavern" })).sort()).toEqual(["clinks", "fire", "room", "voices"]);
  expect(soundscapeOf({ ...base, where: "Study", weather: "rain" }).rainOnWindow).toBeGreaterThan(0);
  expect(soundscapeOf({ ...base, where: "Woods", place: "forest", light: "night" }).crickets).toBeGreaterThan(0);
  expect(soundscapeOf({ ...base, where: "Docks", place: "harbour", weather: "rain" }).rain).toBeGreaterThan(0);
  expect(soundscapeOf({ ...base, where: "Train carriage" })).toEqual({ train: 0.8 });
});
