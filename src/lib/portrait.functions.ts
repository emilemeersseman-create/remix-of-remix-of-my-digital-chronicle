import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { askStory } from "./gateway";
import { moodsPrompt } from "./mood-sheet";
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

/**
 * Paint one face in six moods, in one picture that the app cuts up (`mood-sheet.ts`). That costs
 * little more than one portrait. Same rule: only when the player asks.
 */
export const paintMoods = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ face: z.string().startsWith("data:image/").max(2_000_000), flirty: z.boolean() })
      .parse(d),
  )
  .handler(({ data }) =>
    paintPrompt(moodsPrompt(data.flirty), gatewayKey(), {
      faces: [{ name: "the character", image: data.face }],
      size: "1536x1024",
    }),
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

/** Paint the view of a place. Same rule: only when the player asks. */
export const paintPlace = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ place: z.string().min(1).max(3000) }).parse(d))
  .handler(({ data }) =>
    paintPrompt(
      [
        "A wide photograph of a place from a fictional story, like an establishing shot in a film: real camera, natural light, real materials and wear. Not a painting, drawing or 3D render.",
        "Only the middle third of the height will be kept, as a very wide strip. So everything that matters lies in a horizontal band across the middle: the place seen at eye level, with sky or ceiling above it and plain ground below.",
        "Buildings, objects and lighting fit the time and place. At most a few small, distant figures, whose faces cannot be seen. No text, signs with readable words, frame or border.",
        data.place,
      ].join("\n\n"),
      gatewayKey(),
      { size: "1536x1024" },
    ),
  );

/** Find the lips in a picture when the browser could not. Null when that didn't work. */
export const findMouth = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ image: z.string().startsWith("data:image/").max(2_000_000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const json = await askStory(
      "mouth",
      {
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
      },
      { low: true },
    );
    return { mouth: readMouth(String(json.choices?.[0]?.message?.content ?? "")) };
  });
