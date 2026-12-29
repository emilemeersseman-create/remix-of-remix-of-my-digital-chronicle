import { expect, test } from "bun:test";
import { splitStatus, statusNow } from "./status";
import type { ChatMessage } from "./types";

const ASK = '\n\n---\n**What will you do?**\n- Rest\n- Say: "Time: now"';

test("the six lines leave the story and keep their order", () => {
  const { story, status } = splitStatus(
    `**Clara** nods.\n\nShe leaves.\n\n---\n- **Location**: Docks, Antwerp\n- **Time**: 9:40 PM\n- **Funds:** €43\n- **Inventory**: a key, a ledger${ASK}`,
  );
  expect(story).toBe("**Clara** nods.\n\nShe leaves.");
  expect(status).toEqual([
    { label: "Location", value: "Docks, Antwerp" },
    { label: "Time", value: "9:40 PM" },
    { label: "Funds", value: "€43" },
    { label: "Inventory", value: "a key, a ledger" },
  ]);
});

test("lines that ran together are separated", () => {
  const { story, status } = splitStatus(
    "Rain.\n\n---\n**Location**: Docks **Time**: 9:40 PM - **Funds**: 43",
  );
  expect(story).toBe("Rain.");
  expect(status.map((s) => s.value)).toEqual(["Docks", "9:40 PM", "43"]);
});

test("a ledger with sums keeps the items under each line", () => {
  const { story, status } = splitStatus(
    `The door opens.\n\n---\n\n**Ledger**\n- **Income (this period):** 5 florins\n- **Expenses (this period):**\n  - Rent: 2 florins\n  - Bread: 1 florin\n- **Net change:** 5 − 3 = +2\n- **Net worth:** 10 + 2 = 12 florins${ASK}`,
  );
  expect(story).toBe("The door opens.");
  expect(status[1]).toEqual({
    label: "Expenses (this period)",
    value: "Rent: 2 florins\nBread: 1 florin",
  });
  expect(status.at(-1)).toEqual({ label: "Net worth", value: "10 + 2 = 12 florins" });
});

test("a story without a ledger stays whole", () => {
  for (const text of [
    "The ledger lies open.",
    "Time: that was all he lacked.\n\nHe left.",
    "One.\n\n---\n\nTwo.",
  ])
    expect(splitStatus(text)).toEqual({ story: text, status: [] });
});

test("the newest reply with a ledger counts", () => {
  const say = (role: "user" | "assistant", content: string): ChatMessage => ({
    id: content,
    role,
    content,
    ts: 0,
  });
  const with43 = say("assistant", "A.\n\n---\n- **Time**: noon\n- **Funds**: 43");
  expect(statusNow([with43, say("user", "go"), say("assistant", "B.")])[1].value).toBe("43");
  expect(statusNow([])).toEqual([]);
});
