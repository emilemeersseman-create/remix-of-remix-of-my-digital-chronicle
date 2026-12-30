import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readUpdates } from "./characters";
import { askStory } from "./gateway";
import { TIES_FIELD } from "./ties";

/** Find bonds between people in what their cards already say. Only ever runs when the player asks for it. */
export const findTies = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ cards: z.string().min(1).max(60_000) }).parse(d))
  .handler(async ({ data }) => {
    const json = await askStory(
      "ties",
      {
        messages: [
          {
            role: "system",
            content:
              "You keep the character cards of a roleplay campaign. Read the cards and call set_ties once with the bonds between these people that the cards state or clearly show. Leave out everyone without one, and never invent any.",
          },
          { role: "user", content: data.cards },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_ties",
              description: "Write down who is bound to whom.",
              parameters: {
                type: "object",
                properties: {
                  characters: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: { name: { type: "string", description: "Exactly as on the card" }, ties: TIES_FIELD },
                      required: ["name", "ties"],
                    },
                  },
                },
                required: ["characters"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_ties" } },
      },
      { low: true },
    );
    const args = json.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) throw new Error("No ties returned");
    return { updates: readUpdates(JSON.parse(args).characters).map(({ name, ties }) => ({ name, ties })) };
  });
