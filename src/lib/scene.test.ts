import { expect, test } from "bun:test";
import { readLight, readPlace, sceneOf } from "./scene";
import { emptyWorld, type Campaign } from "./types";

const campaign = (world: Partial<Campaign["world"]>, era = "", reply = ""): Campaign =>
  ({
    setup: { era, setting: "", persona: "", tone: "", pace: "grounded" },
    world: { ...emptyWorld(), ...world },
    messages: reply ? [{ id: "1", role: "assistant", content: reply, ts: 0 }] : [],
  }) as unknown as Campaign;

test("places are read from the location", () => {
  expect(readPlace("Fish market, Antwerp", false)).toBe("town");
  expect(readPlace("Port Authority Bus Terminal, New York", true)).not.toBe("sea");
  expect(readPlace("Scheldt docks, Antwerp", false)).toBe("harbour");
  expect(readPlace("Dock office, Antwerp", false)).toBe("indoors");
  expect(readPlace("Street outside the bank, Ghent", false)).toBe("town");
  expect(readPlace("Aboard the Maria, North Sea", false)).toBe("sea");
  expect(readPlace("Brooklyn, New York", true)).toBe("city");
  expect(readPlace("A farm near Ypres", false)).toBe("country");
  expect(readPlace("", false)).toBe("town");
});

test("the time of day is read from clocks and words, and not from dates", () => {
  expect(readLight("9:40 PM")).toBe("night");
  expect(readLight("7:15 a.m.")).toBe("morning");
  expect(readLight("12:05 am")).toBe("night");
  expect(readLight("14:30")).toBe("day");
  expect(readLight("9 PM")).toBe("night");
  expect(readLight("Tuesday evening, 14 October 1890")).toBe("evening");
  expect(readLight("14 October 1890")).toBeUndefined();
  expect(readLight("14.10.1890")).toBeUndefined();
  expect(readLight("half past nine at night, 9:30")).toBe("night");
});

test("the newest status list wins over the record", () => {
  const s = sceneOf(
    campaign(
      { currentDate: "Friday, 3 May 2024", location: "Bus terminal" },
      "",
      "Rain hits the glass.\n\n---\n- **Location**: Pier 44, Brooklyn\n- **Time**: 9:40 PM\n- **Funds**: $4",
    ),
  );
  expect(s.where).toBe("Pier 44, Brooklyn");
  expect(s.when).toBe("9:40 PM, Friday, 3 May 2024");
  expect([s.place, s.light, s.weather, s.modern]).toEqual(["harbour", "night", "rain", true]);
});

test("without a status list, the record and the story are used", () => {
  const s = sceneOf(
    campaign(
      { currentDate: "14 October 1890", location: "Fish market, Antwerp" },
      "1890",
      "The evening smells of herring. Good morning, she jokes.",
    ),
  );
  expect(s.when).toBe("14 October 1890");
  expect([s.place, s.light, s.weather, s.modern]).toEqual(["town", "evening", "clear", false]);
});

test("a run-together status list does not leak into the place", () => {
  const s = sceneOf(
    campaign({}, "", "Hi.\n\n---\n- **Location**: Alley - **Time**: dusk - **Funds**: $4"),
  );
  expect([s.where, s.light]).toEqual(["Alley", "evening"]);
});
