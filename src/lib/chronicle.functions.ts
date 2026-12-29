import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { describeCharacters, mergePeople, namedIn, readUpdates, sceneCharacters } from "./characters";
import {
  dealingsForRecord,
  dealingsForStory,
  dealingsList,
  dealingsRules,
  dealingsTool,
  mergeLeverage,
  mergeMatters,
} from "./dealings";
import { GATEWAY_URL, STORY_MODEL, logUsage, withLowEffort, withTurnNotes } from "./gateway";
import { openBoxesRule, pastSection, withOpenBoxes } from "./setup-text";
import { forget } from "./edits";
import { namingNote } from "./names";
import { playerWord, splitAnswer, withOocReminder } from "./ooc";
import { FEELINGS_RULE, NATURE_FIELD, REACTION_REMINDER, REACTION_RULES, STANDING_FIELD } from "./reactions";
import { PRESENT_FORMAT, WITNESS_RULES, sceneFor } from "./witnesses";
import { SPEAKER_FORMAT } from "./speakers";
import { paint } from "./painter";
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
  nature: z.string().optional(),
  wants: z.string(),
  standing: z.string(),
  history: z.array(z.string()),
  knows: z.array(z.string()),
  lastSeen: z.string(),
  family: z.string().optional(),
  born: z.string().optional(),
  died: z.string().optional(),
});

const matterSchema = z.object({
  id: z.string(),
  what: z.string(),
  who: z.string(),
  due: z.string(),
  outcome: z.string().optional(),
});

const leverageSchema = z.object({
  id: z.string(),
  kind: z.enum(["secret", "own", "favour"]),
  person: z.string(),
  what: z.string(),
  knownBy: z.array(z.string()),
  outcome: z.string().optional(),
});

const worldSchema = z.object({
  netWorth: z.string(),
  currency: z.string(),
  incomeStreams: z.array(ledgerEntrySchema),
  expenses: z.array(ledgerEntrySchema),
  assets: z.array(ledgerEntrySchema),
  liabilities: z.array(ledgerEntrySchema),
  characters: z.array(characterSchema).default([]),
  matters: z.array(matterSchema).default([]),
  leverage: z.array(leverageSchema).default([]),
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

const setupSchema = z
  .object({
    persona: z.string(),
    era: z.string(),
    setting: z.string(),
    tone: z.string(),
    pace: z.enum(["destitute", "glacial", "grounded", "brisk", "legendary"]).default("grounded"),
    /** What happened in the world this campaign continues in. */
    past: z.string().optional(),
  })
  .transform(withOpenBoxes);

const imageSchema = z.string().startsWith("data:image/").max(3_000_000);

/** What the player decided outside the story. */
const playerWordSchema = {
  rulings: z.array(z.string()).default([]),
  corrections: z.array(z.string()).default([]),
};

const turnInputSchema = z.object({
  setup: setupSchema,
  summary: z.string(),
  world: worldSchema,
  recentMessages: z.array(messageSchema),
  userMessage: z.string(),
  /** Who witnessed the latest scene. Missing when unknown. */
  present: z.array(z.string()).optional(),
  /** Pictures attached to this action, as data URLs. */
  images: z.array(imageSchema).max(6).default([]),
  /** What earlier pictures showed. */
  pictureNotes: z.array(z.string()).default([]),
  ...playerWordSchema,
});

const summarizeInputSchema = z.object({
  setup: setupSchema,
  previousSummary: z.string(),
  world: worldSchema,
  messagesToCompress: z.array(messageSchema),
  ...playerWordSchema,
});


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
- After narrating events, suggest exactly three things the player could do or say next (format below).
- Be historically accurate but allow the player's choices to alter history.
- Track time. When the player acts, advance the in-world date plausibly.
- Track money meticulously. Every income, expense, investment, gift, war, or scheme must update their financial position.
- Reference real historical figures, events, prices, and customs of the era.
- Keep narration tight: 2–5 short paragraphs per turn. Quality over length.
- If the active character dies, retires, or hands over their estate, smoothly transition to an heir or successor (note this in the chronicle and generations log). Continue the campaign through the new character.

CHARACTERS:
Each card is what is true about that person. Keep their look, way of speaking, nature, wants and shared history consistent with it. People act only on what they could know: a secret on one card is unknown to others, and the player may not know it either, so never state it outright.
The cards of the people in the current scene come with the newest message.

${REACTION_RULES}

${WITNESS_RULES}

PICTURES FROM THE PLAYER:
The player may attach pictures to show what they mean, such as a building they want to live in. Look at them closely and treat what they show as how that thing looks in this world. Their words say what the picture is for. Work its visible details into the scene, and never contradict them later. Fit it to the era where needed.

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

The app turns these three lines into buttons that fill the player's text box, so write each one as the player's own message: first person, ready to send, at most 25 words, plain text without bold. Make them clearly different from each other, fitting this exact moment and what the player character knows. Mix things to do with things to say, and put spoken words in quotation marks.

${SPEAKER_FORMAT}

${PRESENT_FORMAT}

THE NEWEST MESSAGE starts with notes from the app: cards of the people in the scene, open matters, secrets and favours, and the player's word, which outranks everything here. They are for you alone. The player's own message follows them.

${pastSection(setup.past)}PERSISTENT WORLD STATE (canonical — treat as truth, do not contradict; it can lag a few turns behind, so where the latest messages show newer dates, amounts or events, the messages win. Never apply a transaction twice):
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

KEY FACTS (must remember forever):
${world.keyFacts.length ? world.keyFacts.map((f) => `  • ${f}`).join("\n") : "  (none yet)"}

PICTURES SHOWN EARLIER:
${pictureNotes.map((n) => `- ${n}`).join("\n") || "(none)"}

CAMPAIGN-SO-FAR SUMMARY:
${summary || "(this is the very beginning of the campaign)"}`;
}

/** What changes from turn to turn. It goes with the newest message, so the prompt above can be cached. */
function turnNotes(data: z.infer<typeof turnInputSchema>): string {
  const { world } = data;
  const scene = sceneFor(world.characters, data.present, data.userMessage);
  return [
    `CHARACTERS:\n${sceneCharacters(world.characters, data.recentMessages, data.userMessage, scene && [...scene.present, ...scene.named])}`,
    dealingsForStory(world.matters, world.leverage, scene),
    REACTION_REMINDER,
    namingNote(),
    playerWord(data.rulings, data.corrections),
    "END YOUR REPLY as the format says, also where earlier replies here lack a part: a horizontal rule, the **Ledger** block with its sums, a horizontal rule, the three suggestions, and the Present line. In the scene, every spoken line has its [[name|w]] or [[name|m]] mark right before the quotation mark.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const playTurn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => turnInputSchema.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const action = withTurnNotes(turnNotes(data), withOocReminder(data.userMessage));
    const messages = [
      { role: "system", content: systemPrompt(data.setup, data.summary, data.world, data.pictureNotes) },
      ...data.recentMessages,
      {
        role: "user",
        content: data.images.length
          ? [
              { type: "text", text: action },
              ...data.images.map((url) => ({ type: "image_url", image_url: { url } })),
            ]
          : action,
      },
    ];

    const res = await withLowEffort((extra) =>
      fetch(GATEWAY_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: STORY_MODEL, messages, stream: false, ...extra }),
      }),
    );

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (res.status === 403) throw new Error("FORBIDDEN");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    logUsage("story", json);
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
    "Changes to character cards: ONLY people who are new, about whom something changed, or who appear in this transcript and have no nature on their card yet. Leave out everyone else, and leave out every field that did not change. Never make a card for the character the player currently plays.",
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
      nature: { type: "string", description: NATURE_FIELD },
      wants: { type: "string", description: "What they are after now" },
      standing: { type: "string", description: STANDING_FIELD },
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
      "Update the canonical world state based on what has just happened. Give the complete current money, asset and debt lists. For characters, matters, leverage, relationships, newKeyFacts, newChronicleEntries and generations, give ONLY what is new or changed; everything else is kept automatically.",
    parameters: {
      type: "object",
      properties: {
        currentDate: { type: "string", description: "In-world date, as exact as the story allows and with the day where known, because due dates are compared with it" },
        location: { type: "string" },
        netWorth: { type: "string" },
        currency: { type: "string" },
        incomeStreams: ledgerArr,
        expenses: ledgerArr,
        assets: ledgerArr,
        liabilities: ledgerArr,
        characters: characterUpdates,
        ...dealingsTool,
        relationships: { ...ledgerArr, description: "ONLY families, factions and other groups that are new or whose standing with the player changed. People go in characters." },
        newKeyFacts: {
          type: "array",
          items: { type: "string" },
          description: "ONLY facts that are new in this transcript and must be remembered forever: lasting truths, sworn enemies, lifelong oaths. Matters and leverage have their own lists. Past facts are kept automatically. If one is no longer true, add a line saying so.",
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
        forget: {
          type: "array",
          items: { type: "string" },
          description:
            "Only when a ruling of the player removes something from the story: the exact card names, exact relationship labels, exact key facts, and matter or leverage ids to delete. Usually empty.",
        },
        newSummary: {
          type: "string",
          description: "Updated rolling summary of the whole campaign. Tight, chronological, 3–10 short paragraphs. Preserve every meaningful event, name, deal, oath, debt and unresolved thread.",
        },
      },
      required: [
        "currentDate", "location", "netWorth", "currency",
        "incomeStreams", "expenses", "assets", "liabilities",
        "characters", "matters", "leverage", "relationships", "newKeyFacts", "newChronicleEntries", "generations", "newSummary",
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

    const res = await withLowEffort((extra) => fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: STORY_MODEL,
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
        ...extra,
      }),
    }));
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    logUsage("picture", json);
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
        model: STORY_MODEL,
        messages: [
          {
            role: "system",
            content: `You keep the character cards of a long roleplay campaign. Read this part of the story, which follows what the cards already say, and call update_characters once. Cover every named character who matters or could return, and skip passers-by. Never invent anything.
${FEELINGS_RULE}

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
    logUsage("older cards", json);
    let raw: unknown;
    try {
      raw = JSON.parse(json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments).characters;
    } catch {
      // The AI answered but not usably, for example because it declined. Trying the same part again would not help.
      console.error("no character cards returned for a part of the story");
    }
    return mergePeople(data, readUpdates(raw));
  });

const CONTINUED_RULE = `- This campaign goes on in the world of an earlier one, and the player now plays the character named above. Never make a card for that character. In key facts, cards and entries from before, "you" is the earlier main character. What happened in the earlier campaign is kept elsewhere: leave it out of the new summary.
`;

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
- Characters, matters, leverage, relationships, key facts, chronicle entries and generations are stored by the app. Return ONLY what is new or changed; never repeat what is already recorded.
- Make or update a card for every named character who matters or could return. Record what makes them recognisable, and every promise, debt and turning point between them and the player.
- Add a generation whenever a character the player inhabits dies or the lineage continues to an heir. Set diedYear when applicable.
- Financial values: update precisely based on transactions narrated. Compute new net worth as (previous net worth + total income this period − total expenses/losses). Show your work mentally; record the result.
- The new summary must preserve every meaningful event, name, deal, oath, debt, and unresolved thread from BOTH the previous summary and the new transcript.
${FEELINGS_RULE}
- "(OOC: ...)" in a player message is an instruction from outside the story, never an event. Do not record it as something that happened; make the record match it.
- The player's rulings and corrections outrank the transcript, the current state and the previous summary. Where they differ, record the player's version, and leave out of the new summary what a ruling removed from the story.
${dealingsRules(data.world.matters, data.world.leverage, data.setup.past ? "" : data.previousSummary)}
${openBoxesRule(data.setup)}${data.setup.past ? CONTINUED_RULE : ""}- Never invent facts not present in the inputs.`;

    const user = `CURRENT WORLD STATE:
${JSON.stringify({ ...data.world, characters: undefined, matters: undefined, leverage: undefined })}

CHARACTER CARDS (full for people named in the new transcript):
${describeCharacters(data.world.characters, namedIn(data.world.characters, transcript), Infinity)}

${dealingsForRecord(data.world.matters, data.world.leverage)}

PREVIOUS SUMMARY:
${data.previousSummary || "(none yet)"}

PLAYER'S RULINGS, oldest first:
${data.rulings.map((r) => `- ${r}`).join("\n") || "(none)"}

PLAYER'S CORRECTIONS TO THE RECORD (already in the current world state; the transcript may still show the wrong version):
${data.corrections.map((c) => `- ${c}`).join("\n") || "(none)"}

NEW TRANSCRIPT TO FOLD IN:
${transcript}`;

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: STORY_MODEL,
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
    logUsage("bookkeeper", json);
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

    const updated = {
      netWorth: world.netWorth ?? data.world.netWorth,
      currency: world.currency ?? data.world.currency,
      incomeStreams: world.incomeStreams ?? data.world.incomeStreams,
      expenses: world.expenses ?? data.world.expenses,
      assets: world.assets ?? data.world.assets,
      liabilities: world.liabilities ?? data.world.liabilities,
      ...people,
      matters: mergeMatters(data.world.matters, world.matters),
      leverage: mergeLeverage(data.world.leverage, world.leverage, people.characters),
      keyFacts: appendNew(data.world.keyFacts, world.newKeyFacts),
      chronicle: appendNew(data.world.chronicle, world.newChronicleEntries),
      generations,
      currentDate: world.currentDate ?? data.world.currentDate,
      location: world.location ?? data.world.location,
    };
    return {
      // Without a ruling, nothing on record can be removed by the AI.
      world: data.rulings.length ? forget(updated, args.forget) : updated,
      summary: typeof newSummary === "string" && newSummary ? newSummary : data.previousSummary,
    };
  });

const askInputSchema = z.object({
  setup: setupSchema,
  summary: z.string(),
  world: worldSchema,
  recentMessages: z.array(messageSchema),
  /** Earlier questions and answers, so a follow-up question makes sense. */
  earlier: z.array(z.object({ question: z.string(), answer: z.string() })),
  question: z.string(),
  ...playerWordSchema,
});

/** Answer a question outside the story. Nothing in the campaign changes. */
export const askOutside = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => askInputSchema.parse(d))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const { world } = data;
    const scene = data.recentMessages.map((m) => m.content).join("\n");
    const sys = `You advise the player of a long roleplay campaign. The player asks you something OUTSIDE the story: no time passes and no character hears it. You are a well-read expert on the campaign's time and place, and you know its record.

Player character: ${data.setup.persona}
Era: ${data.setup.era}. Setting: ${data.setup.setting}
Now: ${world.currentDate || "unknown date"}, ${world.location || "unknown place"}. Currency on record: ${world.currency || "none"}. Net worth on record: ${world.netWorth}.

RULES:
- Answer the question itself, directly and factually, in at most 150 words. Do not continue the story and do not speak as a character.
- Keep real history apart from what this campaign made up. Say so when you are not sure of a fact.
- If the campaign's record is wrong about the matter, say what is wrong and what it should be.
- Do not give away secrets that the player character does not know, unless the player asks for them.
- After the answer, on a new last line, write "STORY NOTE:" and one or two sentences that tell the storyteller what is true from now on, so the player can add it to the story. Write it as a plain instruction or fact that makes sense on its own. If there is nothing to add, write "STORY NOTE: none".

${pastSection(data.setup.past)}PLAYER'S RULINGS SO FAR:
${data.rulings.map((r) => `- ${r}`).join("\n") || "(none)"}

KEY FACTS:
${world.keyFacts.map((f) => `- ${f}`).join("\n") || "(none)"}

OPEN MATTERS, AND SECRETS AND FAVOURS THE PLAYER HOLDS:
${dealingsList(world.matters, world.leverage)}

CHARACTERS:
${sceneCharacters(world.characters, data.recentMessages, data.question)}

STORY SO FAR:
${data.summary || "(just begun)"}

LATEST SCENE:
${scene || "(none)"}`;

    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: STORY_MODEL,
        messages: [
          { role: "system", content: sys },
          ...data.earlier.flatMap((e) => [
            { role: "user", content: e.question },
            { role: "assistant", content: e.answer },
          ]),
          { role: "user", content: data.question },
        ],
      }),
    });

    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    logUsage("ask", json);
    const reply = splitAnswer(String(json.choices?.[0]?.message?.content ?? ""));
    if (!reply.answer) throw new Error("No answer came back. Please ask again.");
    return reply;
  });

/** Paint a scene. Costs credits, so it only ever runs when the player asks for it. */
export const paintScene = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z
      .object({
        scene: z.string().min(1),
        faces: z
          .array(z.object({ name: z.string().max(200), image: z.string().startsWith("data:image/").max(1_000_000) }))
          .max(4)
          .default([]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");
    return paint(data.scene, key, data.faces);
  });
