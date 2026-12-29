import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GATEWAY_URL, STORY_MODEL, logUsage, withLowEffort } from "./gateway";
import { namingNote } from "./names";
import { readDraft } from "./new-campaign";
import { GAME } from "./ready-made";

const text = (description: string) => ({ type: "string", description }) as const;

const formTool = {
  type: "function" as const,
  function: {
    name: "fill_in_form",
    description: "Fill in the form for a new roleplay campaign.",
    parameters: {
      type: "object",
      properties: {
        title: text("Two to five words"),
        persona: text("Who the player is: name, age, background, one strength, one weakness, what they want. Two or three sentences, third person without 'the player'"),
        era: text("Date, as exact as fits"),
        setting: text("Place and circumstances, one sentence"),
        tone: text("Three to six words"),
        money: text("What they have in cash, with the right currency"),
        belongings: text("One per line, at most five, as 'thing: value or detail'"),
        debts: text("One per line, as 'to whom: how much', or empty"),
        people: {
          type: "array",
          description: "Two or three people the player already knows",
          items: {
            type: "object",
            properties: {
              name: text("Full name"),
              who: text("Who they are, also to the player, one sentence"),
              look: text("Looks, manner and way of speaking, one sentence"),
              nature: text("Temperament, what they value and cannot stand, and whether they are married or attached, one sentence. Never just kind or charming"),
              bond: text("How they feel about the player and why, a few words. Mixed and believable: not all of them are fond of the player, and none is in love unless the idea asks for it"),
              along: { type: "boolean", description: "True only for a companion who is with the player from the first scene" },
            },
            required: ["name", "who", "look", "nature", "bond"],
          },
        },
        secrets: {
          type: "array",
          description: "At most one",
          items: {
            type: "object",
            properties: {
              kind: {
                type: "string",
                enum: ["secret", "own", "favour"],
                description: "secret: the player knows it about someone. own: the player's own. favour: someone owes the player one",
              },
              person: text("Whom it is about, or who owes the favour. Empty for own"),
              what: text("One sentence"),
              knownBy: text("Names of others who know, separated by commas"),
            },
            required: ["kind", "what"],
          },
        },
        matters: {
          type: "array",
          description: "At most one loan, promise or deadline that is coming up",
          items: {
            type: "object",
            properties: { what: text("What must happen, one sentence"), who: text("With whom"), due: text("Date it is due") },
            required: ["what", "who", "due"],
          },
        },
        sceneText: text("How the first scene could open, one or two sentences"),
      },
      required: ["title", "persona", "era", "setting", "tone", "money", "belongings", "people", "sceneText"],
      additionalProperties: false,
    },
  },
};

/** Turn one sentence into a filled in form. Costs credits, so it only runs when the player asks for it. */
export const draftCampaign = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        idea: z.string(),
        /** What the player already filled in, as JSON. */
        own: z.string(),
        rules: z.array(z.string()),
        images: z.array(z.string().startsWith("data:image/").max(3_000_000)).max(6),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY not configured");

    const ask = `THE PLAYER'S IDEA:
${data.idea || "(none; go by the pictures and what is filled in, or surprise them)"}

ALREADY FILLED IN BY THE PLAYER (fixed; make the rest fit it):
${data.own}

HOUSE RULES:
${data.rules.map((r) => `- ${r}`).join("\n") || "(none)"}`;
    const res = await withLowEffort((extra) =>
      fetch(GATEWAY_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: STORY_MODEL,
          messages: [
            {
              role: "system",
              content: `You prepare new campaigns for ${GAME}. Turn the player's idea into a filled in form by calling fill_in_form once. Keep everything the idea says, and make the rest specific and unexpected: real places, plausible prices for the time, names that fit the place, people with motives that will clash. Avoid clichés. Leave room to rise: the player starts small unless the idea says otherwise. Write in the language of the idea.\n\n${namingNote()}`,
            },
            {
              role: "user",
              content: data.images.length
                ? [{ type: "text", text: ask }, ...data.images.map((url) => ({ type: "image_url", image_url: { url } }))]
                : ask,
            },
          ],
          tools: [formTool],
          tool_choice: { type: "function", function: { name: "fill_in_form" } },
          ...extra,
        }),
      }),
    );
    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);

    const json = await res.json();
    logUsage("new campaign form", json);
    try {
      const draft = readDraft(JSON.parse(json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments));
      if (Object.keys(draft).length) return draft;
    } catch {
      /* Reported below. */
    }
    throw new Error("NO_DRAFT");
  });
