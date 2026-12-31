import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { backupName, newestBackups, oldSetupBackups, setupBackupName, setupBackups } from "./backup-files.ts";
import { keptFromFile, missingFrom } from "./starting-points.ts";

const day = (d: number) => new Date(2026, 11, d);

describe("files in the backup folder", () => {
  const file = (id: string, title: string, d: number) => backupName({ id, title, updatedAt: day(d).getTime() });
  it("finds the newest file of each campaign, also after its title changed", () => {
    const names = [file("aaaaaaaa-1", "Old", 28), file("aaaaaaaa-1", "New", 29), file("bbbbbbbb-1", "B", 3), "notes.txt", setupBackupName("quest", day(30))];
    assert.deepEqual(newestBackups(names).sort(), [file("aaaaaaaa-1", "New", 29), file("bbbbbbbb-1", "B", 3)].sort());
  });
  it("keeps the two apps' house rules apart, and seven days of them", () => {
    const quest = Array.from({ length: 9 }, (_, i) => setupBackupName("quest", day(i + 1)));
    const all = [...quest, setupBackupName("chronicle", day(31)), "quest-house-rules-and-starting-points.txt"];
    assert.equal(setupBackups(all, "quest")[0], quest[8]);
    assert.deepEqual(oldSetupBackups(all, "quest"), [quest[1], quest[0]]);
  });
});

describe("house rules and starting points from a file", () => {
  const kept = keptFromFile(JSON.stringify({ rules: ["A", 3, " "], points: [{ id: "1", name: "One", form: { title: "T" } }, { name: "no id" }, null] }));
  it("skips what is malformed", () => {
    assert.deepEqual(kept.rules, ["A"]);
    assert.deepEqual(kept.points.map((p) => [p.id, p.form.title, p.form.people]), [["1", "T", []]]);
    assert.deepEqual(keptFromFile("null"), { rules: [], points: [], pictures: [] });
  });
  it("offers only what is not here yet", () => {
    assert.deepEqual(missingFrom({ rules: ["A"], points: [], pictures: [] }, kept), { rules: [], points: kept.points, pictures: [] });
  });
});
