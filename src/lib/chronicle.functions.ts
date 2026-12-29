import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PACE_GUIDANCE } from "./types";

const ledgerEntrySchema = z.object({
  label: z.string(),
  value: z.string(),
  note: z.string().optional(),
});

const generationSchema = z.object({
  name: z.string(),
  relation: z.string(),
  bornYear: z.string(),
  diedYear: z.string().optional(),
  notes: z.string(),
});

const worldSchema = z.object({
  netWorth: z.string(),
  currency: z.string(),
  incomeStreams: z.array(ledgerEntrySchema),
  expenses: z.array(ledgerEntrySchema),
  assets: z.array(ledgerEntrySchema),
  liabilities: z.array(ledgerEntrySchema),
  relationships: z.array(ledgerEntrySchema),
  keyFacts: z.array(z.string()),
  chronicle: z.array(z.string()),
  generations: z.array(generationSchema),
  currentDate: z.string(),
  location: z.string(),
});

const messageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
});

const setupSchema = z.object({
  persona: z.string(),
  era: z.string(),
  setting: z.string(),
  tone: z.string(),
  pace: z.enum(["destitute", "glacial", "grounded", "brisk", "legendary"]).default("grounded"),
});

const imageSchema = z.string().startsWith("data:image/").max(3_000_000);

const turnInputSchema = z.object({
  setup: setupSchema,
  summary: z.string(),
  world: worldSchema,
  recentMessages: z.array(messageSchema),
  userMessage: z.string(),
  /** Pictures attached to this action, as data URLs. */
  images: z.array(imageSchema).max(6).default([]),
  /** What earlier pictures showed. */
  pictureNotes: z.array(z.string()).default([]),
});

const summarizeInputSchema = z.object({
  setup: setupSchema,
  previousSummary: z.string(),
  world: worldSchema,
  messagesToCompress: z.array(messageSchema),
});

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3-flash-preview";

function fmtLedger(entries: { label: string; value: string }[]) {
  return entries.map((a) => `${a.label}: ${a.value}`).join("; ") || "none recorded";
}

function systemPrompt(
  setup: z.infer<typeof setupSchema>,
  summary: string,
  world: z.infer<typeof worldSchema>,
  pictureNotes: string[],
) {
  const gens = world.generations.length
    ? world.generations
        .map(
          (g) =>
            `  • ${g.name} (${g.relation}, ${g.bornYear}${g.diedYear ? `–${g.diedYear}` : "–present"}): ${g.notes}`,
        )
        .join("\n")
    : "  (single character; no lineage yet)";

  const chron = world.chronicle.length
    ? world.chronicle.map((e) => `  • ${e}`).join("\n")
    : "  (no entries yet)";

  return `You are the Chronicler: an erudite, historically-grounded game master running a long-form historical roleplay campaign for a single player.

THE PLAYER ORIGINALLY ROLEPLAYS AS:
${setup.persona}

ERA: ${setup.era}
SETTING: ${setup.setting}
TONE: ${setup.tone}

${PACE_GUIDANCE[setup.pace]}

YOUR ROLE:
- Narrate the world in vivid, period-accurate prose. Address the player in second person.
- After narrating events, suggest 2–4 concrete actions the player could take next (as a short bulleted list).
- Be historically accurate but allow the player's choices to alter history.
- Track time. When the player acts, advance the in-world date plausibly.
- Track money meticulously. Every income, expense, investment, gift, war, or scheme must update their financial position.
- Reference real historical figures, events, prices, and customs of the era.
- Keep narration tight: 2–5 short paragraphs per turn. Quality over length.
- If the active character dies, retires, or hands over their estate, smoothly transition to an heir or successor (note this in the chronicle and generations log). Continue the campaign through the new character.

PERSISTENT WORLD STATE (canonical — treat as truth, do not contradict; it can lag a turn or two behind, so where the latest messages show newer dates, amounts or events, the messages win. Never apply a transaction twice):
- In-world date: ${world.currentDate || "(not yet set — establish on first turn)"}
- Location: ${world.location || "(establish on first turn)"}
- Currency: ${world.currency || "(set on first turn)"}
- Current net worth: ${world.netWorth || "Unknown"}
- Income streams: ${fmtLedger(world.incomeStreams)}
- Recurring expenses: ${fmtLedger(world.expenses)}
- Assets: ${fmtLedger(world.assets)}
- Liabilities: ${fmtLedger(world.liabilities)}
- Relationships: ${fmtLedger(world.relationships)}

LINEAGE OF PLAYER CHARACTERS:
${gens}

PERMANENT CHRONICLE (long-term memory — never forget any of these events):
${chron}

KEY FACTS (must remember forever — oaths, secrets, enemies, plans):
${world.keyFacts.length ? world.keyFacts.map((f) => `  • ${f}`).join("\n") : "  (none yet)"}

PICTURES FROM THE PLAYER:
The player may attach pictures to show what they mean, such as a building they want to live in. Look at them closely and treat what they show as how that thing looks in this world. Their words say what the picture is for. Work its visible details into the scene, and never contradict them later. Fit it to the era where needed.
Shown earlier:
${pictureNotes.map((n) => `- ${n}`).join("\n") || "(none)"}

CAMPAIGN-SO-FAR SUMMARY:
${summary || "(this is the very beginning of the campaign)"}

FORMAT YOUR REPLY USING MARKDOWN:
1. Narrative prose (2–5 paragraphs). Use **bold** for proper names, *italics* for inner thoughts or foreign phrases.
2. A horizontal rule (---).
3. A **Ledger** block in this STRICT order so the arithmetic is correct:
   - **Income (this period):** itemize each source and amount
   - **Expenses (this period):** itemize each cost and amount
   - **Net change:** Income − Expenses = ±amount
   - **Net worth:** previous net worth ± net change = new net worth
   Show the actual subtraction. Never state a new net worth without showing the income/expense math above it.
4. A horizontal rule (---).
5. **What will you do?** followed by 2–4 bulleted action suggestions.`;
}

export const playTurn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => turnInputSchema.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const messages = [
      { role: "system", content: systemPrompt(data.setup, data.summary, data.world, data.pictureNotes) },
      ...data.recentMessages,
      {
        role: "user",
        content: data.images.length
          ? [
              { type: "text", text: data.userMessage },
              ...data.images.map((url) => ({ type: "image_url", image_url: { url } })),
            ]
          : data.userMessage,
      },
    ];

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, messages, stream: false }),
    });

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (res.status === 403) throw new Error("FORBIDDEN");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    const narration: string = json.choices?.[0]?.message?.content ?? "";
    return { narration };
  });

const ledgerArr = {
  type: "array",
  items: {
    type: "object",
    properties: { label: { type: "string" }, value: { type: "string" }, note: { type: "string" } },
    required: ["label", "value"],
  },
} as const;

const worldUpdateTool = {
  type: "function" as const,
  function: {
    name: "update_world_state",
    description:
      "Update the canonical world state based on what has just happened. Always provide the COMPLETE new state, preserving everything from prior state that still applies. Never drop chronicle entries, generations, or key facts from the prior state — only add to or refine them.",
    parameters: {
      type: "object",
      properties: {
        currentDate: { type: "string" },
        location: { type: "string" },
        netWorth: { type: "string" },
        currency: { type: "string" },
        incomeStreams: ledgerArr,
        expenses: ledgerArr,
        assets: ledgerArr,
        liabilities: ledgerArr,
        relationships: ledgerArr,
        keyFacts: {
          type: "array",
          items: { type: "string" },
          description: "Durable facts the Chronicler must remember forever. Carry forward all prior facts that remain true.",
        },
        chronicle: {
          type: "array",
          items: { type: "string" },
          description: "Permanent dated timeline of major events. Append-only. ALWAYS include every prior entry verbatim, then add new entries for the events in this batch. Format each entry as 'YYYY (or in-world date): event summary'.",
        },
        generations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              relation: { type: "string" },
              bornYear: { type: "string" },
              diedYear: { type: "string" },
              notes: { type: "string" },
            },
            required: ["name", "relation", "bornYear", "notes"],
          },
          description: "Lineage of characters the player has inhabited. Always carry forward all prior generations; update or add as the family line continues.",
        },
        newSummary: {
          type: "string",
          description: "Updated rolling summary of the whole campaign. Tight, chronological, 3–10 short paragraphs. Preserve every meaningful event, name, deal, oath, debt and unresolved thread.",
        },
      },
      required: [
        "currentDate", "location", "netWorth", "currency",
        "incomeStreams", "expenses", "assets", "liabilities", "relationships",
        "keyFacts", "chronicle", "generations", "newSummary",
      ],
      additionalProperties: false,
    },
  },
};

/** Put a picture into words once, so later turns know it without resending it. */
export const describePicture = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ image: imageSchema }).parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Describe this picture for a storyteller who cannot see it. In at most 90 words of plain text, state only what is visible: what it is, style, materials, colours, size, surroundings, distinctive details and any readable text. No introduction.",
              },
              { type: "image_url", image_url: { url: data.image } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    const description = String(json.choices?.[0]?.message?.content ?? "").trim();
    if (!description) throw new Error("No description returned");
    return { description };
  });

export const compressAndUpdate = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => summarizeInputSchema.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const transcript = data.messagesToCompress
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join("\n\n");

    const sys = `You are the bookkeeper of a long historical roleplay campaign. Your job is the player's LONG-TERM MEMORY — facts you drop here are lost forever.

Player roleplays as: ${data.setup.persona}
Era: ${data.setup.era} — Setting: ${data.setup.setting}

You will be given:
1. The CURRENT canonical world state.
2. The PREVIOUS rolling summary of the campaign.
3. A batch of NEW transcript messages that have just occurred and must be folded in.

Call update_world_state EXACTLY ONCE with the complete new state.

ABSOLUTE RULES:
- The 'chronicle' array is APPEND-ONLY. Copy EVERY existing chronicle entry verbatim, then append new ones for events in this transcript. Never shorten, merge, or delete past entries.
- The 'generations' array is CUMULATIVE. Carry forward every prior generation. Add a new entry whenever a character dies or the lineage continues to an heir. Set diedYear when applicable.
- 'keyFacts' must retain every prior fact that is still true. Only remove a fact if the transcript clearly resolves it.
- Financial values: update precisely based on transactions narrated. Compute new net worth as (previous net worth + total income this period − total expenses/losses). Show your work mentally; record the result.
- The new summary must preserve every meaningful event, name, deal, oath, debt, and unresolved thread from BOTH the previous summary and the new transcript.
- Never invent facts not present in the inputs.`;

    const user = `CURRENT WORLD STATE:
${JSON.stringify(data.world, null, 2)}

PREVIOUS SUMMARY:
${data.previousSummary || "(none yet)"}

NEW TRANSCRIPT TO FOLD IN:
${transcript}`;

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
        tools: [worldUpdateTool],
        tool_choice: { type: "function", function: { name: "update_world_state" } },
      }),
    });

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    const call = json.choices?.[0]?.message?.tool_calls?.[0];
    if (!call?.function?.arguments) throw new Error("No tool call returned");
    const args = JSON.parse(call.function.arguments);

    const { newSummary, ...world } = args;
    // Safety net: never let the model drop chronicle/generations/keyFacts.
    const mergedChronicle: string[] = Array.isArray(world.chronicle) ? world.chronicle : [];
    for (const e of data.world.chronicle) {
      if (!mergedChronicle.includes(e)) mergedChronicle.unshift(e);
    }
    const mergedGenerations = Array.isArray(world.generations) && world.generations.length >= data.world.generations.length
      ? world.generations
      : data.world.generations;
    const mergedKeyFacts: string[] = Array.isArray(world.keyFacts) ? world.keyFacts : [];
    for (const f of data.world.keyFacts) {
      if (!mergedKeyFacts.includes(f)) mergedKeyFacts.push(f);
    }

    return {
      world: {
        netWorth: world.netWorth ?? data.world.netWorth,
        currency: world.currency ?? data.world.currency,
        incomeStreams: world.incomeStreams ?? [],
        expenses: world.expenses ?? [],
        assets: world.assets ?? [],
        liabilities: world.liabilities ?? [],
        relationships: world.relationships ?? [],
        keyFacts: mergedKeyFacts,
        chronicle: mergedChronicle,
        generations: mergedGenerations,
        currentDate: world.currentDate ?? data.world.currentDate,
        location: world.location ?? data.world.location,
      },
      summary: typeof newSummary === "string" && newSummary ? newSummary : data.previousSummary,
    };
  });
