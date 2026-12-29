import { expect, test } from "bun:test";
import { lineOf } from "./family";
import { emptyWorld } from "./types";

const g = (name: string, bornYear: string, diedYear?: string) => ({
  name,
  bornYear,
  diedYear,
  relation: "",
  notes: "",
});
const line = (...generations: ReturnType<typeof g>[]) =>
  lineOf({ world: { ...emptyWorld(), generations } });

test("the line goes from oldest to youngest and marks who the player is", () => {
  const all = line(
    g("Hendrik", "1828", "1881"),
    g("Pier", "c. 1801", "1849"),
    g("Mathilde", "1859"),
  );
  expect(all.map((a) => a.name)).toEqual(["Pier", "Hendrik", "Mathilde"]);
  expect(all.map((a) => a.now)).toEqual([false, false, true]);
  expect(all[0].years).toBe("c. 1801 to 1849");
});

test("an unclear year keeps the order of the story", () => {
  expect(line(g("A", "unknown"), g("B", "1700")).map((a) => a.name)).toEqual(["A", "B"]);
});
