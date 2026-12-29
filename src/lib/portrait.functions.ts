import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GATEWAY_URL, logUsage, STORY_MODEL, withLowEffort } from "./gateway";
import { paintPrompt } from "./painter";
import { readMouth } from "./talking-photo";

function gatewayKey(): string {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("LOVABLE_API_KEY not configured");
  return key;
}

const PHOTO =
  "The result must look like a real photograph taken with a portrait lens: natural skin with pores and small imperfections, real fabric, real light. Not a painting, drawing or 3D render. The person is invented: do not make them look like any real person, living or dead. They are fully clothed. No text, frame or border.";

/** Paint someone's portrait. Costs credits, so it only ever runs when the player asks for it. */
export const paintPortrait = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ person: z.string().min(1).max(4000) }).parse(d))
  .handler(({ data }) =>
    paintPrompt(
      [
        "A photorealistic head-and-shoulders portrait of one fictional character from a story, alone, facing the camera, face in the middle of a square image, plain dark background, soft light from one side.",
        PHOTO,
        "Clothing, hair and grooming fit the time, place and position in life below. Show the age that is described, and an adult where no age is given. Where a detail is missing, choose something specific and believable.",
        data.person,
      ].join("\n\n"),
      gatewayKey(),
    ),
  );

/** Paint the narrator. Same rule: only when the player asks. */
export const paintNarrator = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ look: z.string().max(400) }).parse(d))
  .handler(({ data }) =>
    paintPrompt(
      [
        "A photorealistic head-and-shoulders portrait of a woman who tells stories by candlelight. She is an adult in her thirties, elegant and warm, with a calm, knowing look into the camera.",
        "She faces the camera straight on, head upright, in the middle of a square image. Her lips are closed and relaxed, and nothing covers her mouth or chin. Warm candlelight from the left, deep shadow on the right, dark background.",
        "She wears a high-necked dark red dress and a small gold brooch, unless the wish below asks for other clothes. Tasteful and dignified.",
        PHOTO,
        data.look.trim() ? `The player's wish for her look: ${data.look.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      gatewayKey(),
    ),
  );

/** Find the lips in the painted narrator, so the app can move them. Null when that didn't work. */
export const findMouth = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ image: z.string().startsWith("data:image/").max(2_000_000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const key = gatewayKey();
    const res = await withLowEffort((extra) =>
      fetch(GATEWAY_URL, {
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
                  text: "Give the box that tightly fits this person's lips, as [ymin, xmin, ymax, xmax] on a scale from 0 to 1000. Answer with only those four numbers in square brackets.",
                },
                { type: "image_url", image_url: { url: data.image } },
              ],
            },
          ],
          ...extra,
        }),
      }),
    );
    if (!res.ok) throw new Error(`AI gateway error: ${res.status}`);
    const json = await res.json();
    logUsage("mouth", json);
    return { mouth: readMouth(String(json.choices?.[0]?.message?.content ?? "")) };
  });
