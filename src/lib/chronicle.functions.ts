import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { describeCharacters, mergePeople, namedIn, readUpdates, sceneCharacters } from "./characters";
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

const characterSchema = z.object({
  name: z.string(),
  aliases: z.array(z.string()),
  who: z.string(),
  look: z.string(),
  wants: z.string(),
  standing: z.string(),
  history: z.array(z.string()),
  knows: z.array(z.string()),
  lastSeen: z.string(),
  family: z.string().optional(),
  born: z.string().optional(),
  died: z.string().optional(),
});

const worldSchema = z.object({
  netWorth: z.string(),
  currency: z.string(),
  incomeStreams: z.array(ledgerEntrySchema),
  expenses: z.array(ledgerEntrySchema),
  assets: z.array(ledgerEntrySchema),
  liabilities: z.array(ledgerEntrySchema),
  characters: z.array(characterSchema).default([]),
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
  recent: { content: string }[],
  action: string,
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
- After narrating events, suggest exactly three things the player could do or say next (format below).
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
- Families, factions and groups: ${fmtLedger(world.relationships)}

LINEAGE OF PLAYER CHARACTERS:
${gens}

PERMANENT CHRONICLE (long-term memory — never forget any of these events):
${chron}

KEY FACTS (must remember forever — oaths, secrets, enemies, plans):
${world.keyFacts.length ? world.keyFacts.map((f) => `  • ${f}`).join("\n") : "  (none yet)"}

CHARACTERS:
Each card is what is true about that person. Keep their look, way of speaking, wants and shared history consistent with it. People act only on what they could know: a secret on one card is unknown to others, and the player may not know it either, so never state it outright.
${sceneCharacters(world.characters, recent, action)}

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
5. Exactly three suggestions, in this form:
**What will you do?**
- <first suggestion>
- <second suggestion>
- <third suggestion>

The app turns these three lines into buttons that fill the player's text box, so write each one as the player's own message: first person, ready to send, at most 25 words, plain text without bold. Make them clearly different from each other, fitting this exact moment and what the player character knows. Mix things to do with things to say, and put spoken words in quotation marks.`;
}

export const playTurn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => turnInputSchema.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const messages = [
      { role: "system", content: systemPrompt(data.setup, data.summary, data.world, data.pictureNotes, data.recentMessages, data.userMessage) },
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

const characterUpdates = {
  type: "array",
  description:
    "Changes to character cards: ONLY people who are new or about whom something changed in this transcript. Leave out everyone else, and leave out every field that did not change. Never make a card for the character the player currently plays.",
  items: {
    type: "object",
    properties: {
      name: {
        type: "string",
        description:
          "For someone who has a card, the name exactly as on the card. For someone new, their fullest known name, made distinct if another card has the same name.",
      },
      newName: { type: "string", description: "Only when a fuller or different true name for an existing card was learned" },
      aliases: { type: "array", items: { type: "string" }, description: "New nicknames or titles the story uses for them" },
      who: { type: "string", description: "Role or occupation and place in the story, one short sentence" },
      look: { type: "string", description: "Appearance, manner and way of speaking, one or two short sentences" },
      wants: { type: "string", description: "What they are after now" },
      standing: { type: "string", description: "How they feel about the player now, a few words" },
      history: {
        type: "array",
        items: { type: "string" },
        description: "NEW moments only, each one short sentence: deals, promises, favours, betrayals, turning points",
      },
      knows: {
        type: "array",
        items: { type: "string" },
        description: "NEW important things only that they learned or keep secret, each one short sentence",
      },
      lastSeen: { type: "string", description: "Where and when the player last saw them" },
      family: { type: "string", description: "Complete list of known family ties, e.g. 'son of Marta Vogel, married to Lena'" },
      born: { type: "string", description: "Birth year or age with date, only if stated" },
      died: { type: "string", description: "When and how they died, only if they did" },
    },
    required: ["name"],
  },
} as const;

const fillCharactersTool = {
  type: "function" as const,
  function: {
    name: "update_characters",
    description: "Add to the character cards from a part of the story.",
    parameters: {
      type: "object",
      properties: { characters: characterUpdates },
      required: ["characters"],
      additionalProperties: false,
    },
  },
};

const worldUpdateTool = {
  type: "function" as const,
  function: {
    name: "update_world_state",
    description:
      "Update the canonical world state based on what has just happened. Give the complete current money, asset and debt lists. For characters, relationships, newKeyFacts, newChronicleEntries and generations, give ONLY what is new or changed; everything else is kept automatically.",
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
        characters: characterUpdates,
        relationships: { ...ledgerArr, description: "ONLY families, factions and other groups that are new or whose standing with the player changed. People go in characters." },
        newKeyFacts: {
          type: "array",
          items: { type: "string" },
          description: "ONLY facts that are new in this transcript and must be remembered forever: oaths, secrets, enemies, plans. Past facts are kept automatically. If one is no longer true, add a line saying so.",
        },
        newChronicleEntries: {
          type: "array",
          items: { type: "string" },
          description: "New entries for the permanent dated timeline: ONLY major events in this transcript that are not in it yet. Format each as 'YYYY (or in-world date): event summary'.",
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
          description: "Lineage of characters the player has inhabited. ONLY entries that are new or changed, such as an heir taking over or a death; use the same name as before.",
        },
        newSummary: {
          type: "string",
          description: "Updated rolling summary of the whole campaign. Tight, chronological, 3–10 short paragraphs. Preserve every meaningful event, name, deal, oath, debt and unresolved thread.",
        },
      },
      required: [
        "currentDate", "location", "netWorth", "currency",
        "incomeStreams", "expenses", "assets", "liabilities",
        "characters", "relationships", "newKeyFacts", "newChronicleEntries", "generations", "newSummary",
      ],
      additionalProperties: false,
    },
  },
};

/** Relationship lines from the AI, skipping anything malformed. */
function readLines(raw: unknown): z.infer<typeof ledgerEntrySchema>[] {
  return Array.isArray(raw) ? raw.filter((r) => ledgerEntrySchema.safeParse(r).success) : [];
}

/** Lines to add to a list that is only ever added to. */
function appendNew(old: string[], added: unknown): string[] {
  const lines = Array.isArray(added) ? added.filter((s): s is string => typeof s === "string" && !!s.trim()) : [];
  return [...old, ...lines.filter((s) => !old.includes(s))];
}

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

/** Fill in cards for a campaign played before cards existed, from its saved messages. */
export const fillCharacters = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        setup: setupSchema,
        characters: z.array(characterSchema),
        relationships: z.array(ledgerEntrySchema),
        messages: z.array(messageSchema),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const transcript = data.messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n");
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: `You keep the character cards of a long roleplay campaign. Read this part of the story, which follows what the cards already say, and call update_characters once. Cover every named character who matters or could return, and skip passers-by. Never invent anything.

The player's character at the start: ${data.setup.persona}
Era: ${data.setup.era}. Setting: ${data.setup.setting}`,
          },
          {
            role: "user",
            content: `CARDS SO FAR:
${describeCharacters(data.characters, namedIn(data.characters, transcript), Infinity)}

KNOWN RELATIONSHIPS:
${data.relationships.map((r) => `- ${r.label}: ${r.value}`).join("\n") || "(none)"}

STORY:
${transcript}`,
          },
        ],
        tools: [fillCharactersTool],
        tool_choice: { type: "function", function: { name: "update_characters" } },
      }),
    });

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    let raw: unknown;
    try {
      raw = JSON.parse(json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments).characters;
    } catch {
      // The AI answered but not usably, for example because it declined. Trying the same part again would not help.
      console.error("no character cards returned for a part of the story");
    }
    return mergePeople(data, readUpdates(raw));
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

Call update_world_state EXACTLY ONCE.

ABSOLUTE RULES:
- Characters, relationships, key facts, chronicle entries and generations are stored by the app. Return ONLY what is new or changed; never repeat what is already recorded.
- Make or update a card for every named character who matters or could return. Record what makes them recognisable, and every promise, debt, secret and turning point between them and the player.
- Add a generation whenever a character the player inhabits dies or the lineage continues to an heir. Set diedYear when applicable.
- Financial values: update precisely based on transactions narrated. Compute new net worth as (previous net worth + total income this period − total expenses/losses). Show your work mentally; record the result.
- The new summary must preserve every meaningful event, name, deal, oath, debt, and unresolved thread from BOTH the previous summary and the new transcript.
- Never invent facts not present in the inputs.`;

    const user = `CURRENT WORLD STATE:
${JSON.stringify({ ...data.world, characters: undefined }, null, 2)}

CHARACTER CARDS (full for people named in the new transcript):
${describeCharacters(data.world.characters, namedIn(data.world.characters, transcript), Infinity)}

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
    const people = mergePeople(data.world, readUpdates(world.characters), readLines(world.relationships));
    const generations = [...data.world.generations];
    for (const raw of Array.isArray(world.generations) ? world.generations : []) {
      const g = generationSchema.safeParse(raw);
      if (!g.success) continue;
      const i = generations.findIndex((old) => old.name === g.data.name);
      if (i >= 0) generations[i] = { ...generations[i], ...g.data, diedYear: g.data.diedYear || generations[i].diedYear };
      else generations.push(g.data);
    }

    return {
      world: {
        netWorth: world.netWorth ?? data.world.netWorth,
        currency: world.currency ?? data.world.currency,
        incomeStreams: world.incomeStreams ?? data.world.incomeStreams,
        expenses: world.expenses ?? data.world.expenses,
        assets: world.assets ?? data.world.assets,
        liabilities: world.liabilities ?? data.world.liabilities,
        ...people,
        keyFacts: appendNew(data.world.keyFacts, world.newKeyFacts),
        chronicle: appendNew(data.world.chronicle, world.newChronicleEntries),
        generations,
        currentDate: world.currentDate ?? data.world.currentDate,
        location: world.location ?? data.world.location,
      },
      summary: typeof newSummary === "string" && newSummary ? newSummary : data.previousSummary,
    };
  });
