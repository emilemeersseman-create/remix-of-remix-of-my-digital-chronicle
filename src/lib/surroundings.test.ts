import { expect, test } from "bun:test";
import { moodOf } from "./mood";
import { lightFilter, paintedPlace, placeKey } from "./places";
import { sceneOf } from "./scene";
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
test("clubs get music, and a love scene turns the rest down", () => {
  const club = { where: "The Velvet Strip Club, Soho", place: "indoors", light: "night", weather: "clear", modern: true } as const;
  expect(soundscapeOf(club).clubBeat).toBeGreaterThan(0);
  expect(soundscapeOf({ ...club, where: "Cabaret", modern: false }).slowMusic).toBeGreaterThan(0);
  expect(soundscapeOf({ ...club, where: "Golf club" }).clubBeat).toBeUndefined();
  const bedroom = { ...club, where: "Bedroom" };
  expect(soundscapeOf(bedroom).slowMusic).toBeUndefined();
  const love = soundscapeOf({ ...bedroom, intimate: true });
  expect(Object.keys(love).sort()).toEqual(["heartbeat", "room", "sheets", "slowMusic", "traffic"]);
  expect(love.traffic!).toBeLessThan(soundscapeOf(bedroom).traffic!);
});
test("a love scene is recognised by several words, and never with violence or children", () => {
  const at = (content: string) =>
    sceneOf({ setup: { setting: "Nightclub", era: "Present day" }, world: {}, messages: [{ role: "assistant", content }] } as never);
  expect(at("She kisses you slowly and pulls you onto the bed, her lips warm.").intimate).toBe(true);
  expect(at("Ze kust je, streelt je rug en trekt je tussen de lakens.").intimate).toBe(true);
  expect(at("A painting of a naked woman hangs above the bar.").intimate).toBe(false);
  expect(at("Blood on the sheets of the bed; her lips are blue, naked fear.").intimate).toBe(false);
  expect(at("The child gets a kiss and goes to bed under warm sheets.").intimate).toBe(false);
  expect(at("Music.").place).toBe("indoors");
});
