const GATEWAY = "https://ai.gateway.lovable.dev/v1";

/** Paints first. Good and cheap at medium quality; high costs about four times as much. */
const PAINTER = "openai/gpt-image-2.5-flare";
const QUALITY = "medium";
/** OpenAI's own setting for less strict filtering. Its hard limits still apply. */
const MODERATION = "low";
/** Steps in when the first declines. Costs about twice as much, but rarely refuses fights or crime. */
const SECOND_PAINTER = "google/gemini-3.1-flash-lite-image";

export interface Painting {
  /** A data URL. */
  image: string;
  /** True when the first painter declined the scene. */
  second: boolean;
}

/** Someone's face, to be recognised in the picture. */
export interface KnownFace {
  name: string;
  /** A data URL. */
  image: string;
}

export function painterPrompt(scene: string, faces: KnownFace[] = []): string {
  return [
    "Show one moment from the fictional story below as a photograph taken on a film set: a real camera, natural light, real skin, fabric and stone, period-accurate clothing and buildings, expressive faces. Not a painting, drawing or 3D render.",
    faces.length
      ? [
          `The reference pictures show invented characters from this story: ${faces.map((f, i) => `picture ${i + 1} is ${f.name}`).join(", ")}.`,
          "Their faces are locked. Whoever of them is in the scene must be recognisable at once as the same individual: the same bone structure and face shape, eyes, eyebrows, nose, mouth, jaw, skin tone, age, marks, hair colour, hairline and hairstyle. Do not beautify, smooth, make younger or average out a face, and do not blend two of them.",
          "Only the expression may change, to fit the emotion of the moment, and with it the angle and the light. Hair may be wet, loose or covered when the scene says so.",
          "Take clothes from the scene. Do not copy the pictures' backgrounds or poses, and nobody else gets those faces. Choose a moment and a distance at which these faces are large and clear enough to be recognised, turned at least partly towards the camera.",
        ].join(" ")
      : "",
    'The story calls the player "you". Show the scene through their eyes, or show them from behind, without their face.',
    `Everyone is invented: ${faces.length ? "apart from following the reference pictures, " : ""}. When the text names a real or historical figure, use their real appearance, at the age they had then.`,
    "Choose the most striking visible moment. Show only what the text states or what its time and place imply; do not add other characters or move it elsewhere.",
    "The cast are adults in costume. Show what the text describes as directly as a serious film for adults: fights, weapons, blood, injuries and death with their full weight, and romance through closeness, longing looks, touch, embraces and kisses.",
    "When the story says an adult is naked or undressed, show them in plain underwear or swimwear, or covered by what the scene offers: a sheet, a towel, a robe, water. Keep it natural and unposed, as part of the story. The characters of this story are invented, so this goes for all adults among them. ",
    "Famous and period works of art that belong to the place, such as Michelangelo's David, a classical marble or a Renaissance painting, look as they really do, nudes included. ",
    "No text, captions, speech bubbles or interface in the image.",
    scene.slice(0, 12000),
    faces.length
      ? `Before finishing, compare ${faces.map((f) => f.name).join(", ")} with the reference pictures: each face must still be that same person.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function call(path: string, key: string, body: object): Promise<Response> {
  const form = body instanceof FormData;
  const res = await fetch(`${GATEWAY}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      ...(!form && { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
  });
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
  return res;
}

/** Paint a scene, and let a second model try when the first declines it. */
export const paint = (scene: string, key: string, faces: KnownFace[] = []): Promise<Painting> =>
  paintPrompt(painterPrompt(scene, faces), key, { faces });

/** The same request with example pictures goes to another address, as a form with files. */
async function withFaces(prompt: string, size: string, faces: KnownFace[]): Promise<FormData> {
  const form = new FormData();
  for (const [name, value] of Object.entries({ model: PAINTER, prompt, quality: QUALITY, size, n: "1", moderation: MODERATION }))
    form.append(name, value);
  for (const [i, { image }] of faces.entries()) {
    const file = await (await fetch(image)).blob();
    form.append("image[]", file, `face-${i + 1}.${file.type === "image/png" ? "png" : "jpg"}`);
  }
  return form;
}

/** Make a picture from a finished prompt, with the second model as a fallback. */
export async function paintPrompt(
  prompt: string,
  key: string,
  { faces = [], size = "1024x1024" }: { faces?: KnownFace[]; size?: "1024x1024" | "1536x1024" } = {},
): Promise<Painting> {
  const first = faces.length
    ? await call("images/edits", key, await withFaces(prompt, size, faces))
    : await call("images/generations", key, {
    model: PAINTER,
    prompt,
    quality: QUALITY,
    size,
    n: 1,
    moderation: MODERATION,
  });
  if (first.ok) {
    const b64 = (await first.json()).data?.[0]?.b64_json;
    if (typeof b64 === "string" && b64) return { image: `data:image/png;base64,${b64}`, second: false };
  } else {
    const reason = (await first.text()).slice(0, 500);
    console.error("first painter:", first.status, reason);
    // Only a refused request goes on to the second painter, not a service that is down.
    if (first.status < 400 || first.status >= 500)
      throw new Error("The image service is not available right now. Please try again in a moment.");
  }

  const second = await call("chat/completions", key, {
    model: SECOND_PAINTER,
    messages: [
      {
        role: "user",
        content: faces.length
          ? [
              ...faces.map((f) => ({ type: "image_url", image_url: { url: f.image } })),
              { type: "text", text: prompt },
            ]
          : prompt,
      },
    ],
    modalities: ["image", "text"],
  });
  if (!second.ok) {
    console.error("second painter:", second.status, (await second.text()).slice(0, 500));
    throw new Error("Neither image model would make this picture. Try again with something else.");
  }
  const image = (await second.json()).choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (typeof image !== "string" || !image)
    throw new Error("Neither image model would make this picture. Try again with something else.");
  return { image, second: true };
}
