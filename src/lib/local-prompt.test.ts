import { expect, test } from "bun:test";
import { localMessages } from "./local-prompt";
import { splitSuggestions } from "./suggestions";
import { splitStatus } from "./status";

const turn = {
  setup: { persona: "Emil, a student", era: "today", setting: "a shared flat", tone: "wry" },
  now: "As last recorded: Tuesday",
  facts: ["Rent is due on the 1st"],
  summary: "x ".repeat(5000) + "They drank wine.",
  cards: "Dora: flatmate",
  matters: "",
  rulings: [],
  corrections: [],
  chat: [
    { role: "assistant" as const, content: `${"old ".repeat(3000)}` },
    { role: "user" as const, content: "I go to bed." },
    {
      role: "assistant" as const,
      content:
        "You close your eyes and sleep.\n\n---\n- **Location**: Flat, Ghent\n- **Time**: Tuesday night\n- **Funds**: €900\n\nPresent: nobody",
    },
  ],
  action: "Continue to Wednesday morning",
  pace: "normal" as const,
  ledgerLabels: ["Location", "Time", "Funds"],
};

test("a small model reads where the scene stopped, then the action, then the format", () => {
  const messages = localMessages(turn);
  const final = messages.at(-1)!.content;
  const order = [
    "You close your eyes and sleep.",
    "Continue to Wednesday morning",
    "- **Time**: Tuesday night",
    "**What will you do?**",
    "Present:",
  ];
  const at = order.map((s) => final.indexOf(s));
  expect(at.every((n) => n >= 0)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  expect(messages[2].content).toBe("You close your eyes and sleep.\n\nPresent: nobody");
  expect(messages[0].content).toContain("They drank wine.");
  expect(messages.reduce((n, m) => n + m.content.length, 0)).toBeLessThan(20_000);
});

test("without a ledger it asks for the place", () => {
  const final = localMessages({ ...turn, ledgerLabels: [] }).at(-1)!.content;
  expect(final).toContain("Place: <building");
  expect(final).not.toContain("**Funds**");
});

test("suggestions without the usual heading still become buttons", () => {
  const ledger = "She waits.\n\n---\n- **Location**: Flat\n- **Time**: Morning\n";
  for (const middle of ["\n---\n", "", "\n**Suggestions:**\n", "\n- **What do you do?**\n"]) {
    const reply = `${ledger}${middle}- I get up.\n- "Morning, Dora."\n- I check my phone.`;
    expect(splitSuggestions(reply).suggestions).toEqual([
      "I get up.",
      '"Morning, Dora."',
      "I check my phone.",
    ]);
    expect(splitStatus(reply).status.map((s) => s.label)).toEqual(["Location", "Time"]);
  }
});

test("a list in the story or the ledger is no suggestion", () => {
  expect(splitSuggestions("On the table:\n\n- a key\n- a knife").suggestions).toEqual([]);
  const sums =
    "Rain.\n\n---\n**Ledger**\n- **Income:** 5\n- **Expenses:**\n  - bread 1\n  - beer 2";
  expect(splitSuggestions(sums).suggestions).toEqual([]);
});
