import { expect, test } from "bun:test";
import {
  formSchema,
  joinReply,
  localPrompt,
  onlyStory,
  reallyPresent,
  sameMoney,
  withoutPlayerLines,
} from "./local-prompt";
import { readReply } from "./speakers";
import { splitSuggestions } from "./suggestions";
import { splitStatus } from "./status";

const turn = {
  setup: { persona: "Emil, a student", era: "today", setting: "a shared flat", tone: "wry" },
  now: "As last recorded: Tuesday",
  facts: ["Rent is due on the 1st"],
  summary: "x ".repeat(5000) + "They drank wine.",
  cards: "Dora: flatmate",
  people: ["Dora Vos"],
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

test("a small model reads where the scene stopped, then the action, and no format", () => {
  const { messages, form, ledger } = localPrompt(turn);
  const final = messages.at(-1)!.content;
  const at = ["You close your eyes and sleep.", "Continue to Wednesday morning"].map((s) =>
    final.indexOf(s),
  );
  expect(at[0]).toBeGreaterThan(0);
  expect(at[1]).toBeGreaterThan(at[0]);
  expect(final).not.toContain("**");
  expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  expect(messages[2].content).toBe("You close your eyes and sleep.");
  expect(messages[0].content).toContain("They drank wine.");
  expect(messages.reduce((n, m) => n + m.content.length, 0)).toBeLessThan(20_000);
  expect(form).toContain("Funds: €900");
  expect(Object.keys(formSchema(ledger).properties)).toEqual([
    "Location",
    "Time",
    "Funds",
    "place",
    "present",
    "suggestions",
  ]);
});

test("story and form become a reply the app reads as usual", () => {
  const prompt = localPrompt(turn);
  const form = {
    Time: "Wednesday, 08:15",
    Funds: "",
    present: ["Dora"],
    suggestions: ["I get up.", '"Morning, Dora."', "I wait."],
  };
  const reply = readReply(joinReply('Sun. [[Dora|w]]"Coffee?"', prompt, form));
  const { story, status } = splitStatus(reply.content);
  expect(story).toBe('Sun. "Coffee?"');
  expect(status.map((s) => s.value)).toEqual(["Flat, Ghent", "Wednesday, 08:15", "€900"]);
  expect(splitSuggestions(reply.content).suggestions).toEqual(form.suggestions);
  expect(reply.present).toEqual(["Dora"]);
  const plain = readReply(
    joinReply(
      "Sun.",
      { ...prompt, ledger: [] },
      { place: "Kitchen, Ghent", present: [], suggestions: ["a", "b", "c"] },
    ),
  );
  expect(plain).toMatchObject({ place: "Kitchen, Ghent", present: [] });
  expect(splitSuggestions(plain.content).story).toBe("Sun.");
  expect(joinReply("Sun.", { ...prompt, ledger: [] }, null)).toBe("Sun.");
});

test("the story stops where the model talks for the player", () => {
  const start = `The kitchen smells of coffee and Dora hums a song while she fries two eggs for breakfast. [[Dora|w]]"Morning, Emil," she says.`;
  const lines = [
    '\n\n"Good morning," you say, smiling. "It smells good."',
    "\n\nYou quickly reply, “Thanks.”",
    '\n\n[[Emil|m]]"Hi," I say.',
    '\n\n"Goedemorgen," antwoord je.',
    '\n\nJe zegt: "Dag."',
  ];
  for (const own of lines) {
    expect(withoutPlayerLines(start + own + " More.", "Continue to morning")).toBe(start);
    expect(withoutPlayerLines(start + own, 'I say "good morning"')).toBe(start + own);
  }
  expect(withoutPlayerLines(`${start} "Did you say something?"`, "Wait")).toContain("Did you say");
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

test("a garbled currency sign is put right, also in the next turn", () => {
  expect(sameMoney("€2,450.00", "]==2,450.00")).toBe("€2,450.00");
  expect(sameMoney("€2,450.00", "]==2,430.50")).toBe("€2,430.50");
  expect(sameMoney("1200 BEF", "1150")).toBe("1150 BEF");
  expect(sameMoney("€900", "€880 (wine)")).toBe("€880 (wine)");
  expect(sameMoney("€900", "unchanged")).toBe("€900");
  const garbled = {
    role: "assistant" as const,
    content: "Morning.\n\n---\n- **Location**: Flat\n- **Funds**: ]==880",
  };
  const { ledger } = localPrompt({ ...turn, chat: [...turn.chat, garbled] });
  expect(ledger.find((l) => l.label === "Funds")?.value).toBe("€880");
});

test("who is there is never the player, nor somebody the story does not name", () => {
  const who = {
    people: ["Dora Vos", "Kim Lee"],
    present: [],
    persona: "Emil Maes, a student who lives with Dora Vos",
  };
  const story = "Dora pours coffee.";
  expect(reallyPresent(["Emil Maes", "Dora Vos", "Kim Lee", "player"], story, who)).toEqual([
    "Dora Vos",
  ]);
  expect(reallyPresent(["Kim Lee"], "She nods.", { ...who, present: ["Kim Lee"] })).toEqual([
    "Kim Lee",
  ]);
  expect(onlyStory("You step out.\n\nPresent: Emil Maes")).toBe("You step out.");
});
