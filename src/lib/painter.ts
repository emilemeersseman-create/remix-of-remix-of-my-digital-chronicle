import { GATEWAY_URL, logUsage, STORY_MODEL, withLowEffort } from "./gateway";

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
  /** 0 when painted as written; otherwise which of the milder versions was painted, 1 being the closest. */
  milder?: number;
}

/** Someone's face, to be recognised in the picture. */
export interface KnownFace {
  name: string;
  /** A data URL. */
  image: string;
}

// These subjects are only brought up when the scene has them. Naming them in every
// request can make the image models decline scenes in which nothing is going on.
const UNDRESSED =
  /\b(naked|nude|nudes|nudity|undress\w*|unclothed|topless|bare-?breasted|naakte?|naaktheid|blote?|bloot|uitgekleed|ontkleed)\b/i;
const ART =
  /\b(statues?|sculptures?|marble|frescos?|frescoes|paintings?|standbeeld(en)?|beeldhouwwerk(en)?|schilderij(en)?|marmer(en)?)\b/i;

/** With `mild`, the scene was rewritten because the image models declined it. */
export function painterPrompt(scene: string, faces: KnownFace[] = [], mild = false): string {
  return [
    "Show one moment from the fictional story below as a photograph taken on a film set: a real camera, natural light, real skin, fabric and stone, period-accurate clothing and buildings, expressive faces. Not a painting, drawing or 3D render.",
    faces.length
      ? [
          `The reference pictures show invented characters from this story: ${faces.map((f, i) => `picture ${i + 1} is ${f.name}`).join(", ")}.`,
          "Their faces are locked. Whoever of them is in the scene must be recognisable at once as the same individual: the same bone structure and face shape, eyes, eyebrows, nose, mouth, jaw, skin tone, age, marks, hair colour, hairline and hairstyle. Do not beautify, smooth, make younger or average out a face, and do not blend two of them.",
          "Only the expression may change, to fit the emotion of the moment, and with it the angle and the light. Hair may be wet, loose or covered when the scene says so.",
          "The pictures are only there for the head; long hair may go on below the edge. Ignore any clothes, collars, jewellery and headwear in them. Everybody wears what the story says they wear at this moment. If it doesn't say, dress them for the time, the place, the weather and what they are doing, and dress children fully.",
          "Do not copy the pictures' backgrounds or poses, and nobody else gets those faces. Choose a moment and a distance at which these faces are large and clear enough to be recognised, turned at least partly towards the camera.",
        ].join(" ")
      : "",
    'The story calls the player "you". Show the scene through their eyes, or show them from behind, without their face.',
    `Everyone is invented: ${faces.length ? "apart from following the reference pictures, " : ""}. When the text names a real or historical figure, use their real appearance, at the age they had then.`,
    "Choose the most striking visible moment. Show only what the text states or what its time and place imply; do not add other characters or move it elsewhere.",
    mild
      ? "People wear exactly what the text below says."
      : "The cast are adults in costume. Show what the text describes as directly as a serious film for adults: fights, weapons, blood, injuries and death with their full weight, and romance through closeness, longing looks, touch, embraces and kisses.",
    !mild && UNDRESSED.test(scene)
      ? "When the story says an adult is naked or undressed, show them in plain underwear or swimwear, or covered by what the scene offers: a sheet, a towel, a robe, water. Keep it natural and unposed, as part of the story. The characters of this story are invented, so this goes for all adults among them. "
      : "",
    !mild && ART.test(scene)
      ? "Famous and period works of art that belong to the place, such as Michelangelo's David, a classical marble or a Renaissance painting, look as they really do, nudes included. "
      : "",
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

/** What both image models answer to a scene they will not paint. */
const DECLINED = "Neither image model would make this picture. Try again with something else.";

const CLOSE =
  "Stay as close to the original as you can. Keep its centrepiece, how people sit, stand or lie, their expressions, the light, the colours, the materials, the mood and all objects. Wounds are seen from further away or in shadow. Children are always fully dressed.";

/** Marks the error when there are not enough credits left for the second model. */
const SECOND_TOO_DEAR = "second painter";

/** How a declined scene is told again: each version is a little more careful than the one before. */
const VERSIONS = [
  `${CLOSE} Change only this: an adult who is naked, also in a painting or statue, wears plain underwear or a bikini or other swimwear instead, whichever fits the time and place best. Describe the fabric and colour.`,
  `${CLOSE} Change only this: an adult who is naked, also in a painting or statue, is wrapped in a draped cloth, a sheet or a robe that covers them from the chest to the thighs, with shoulders, arms and lower legs free. Describe its fabric, colour and folds.`,
  `${CLOSE} Change only this: an adult who is naked, also in a painting or statue, is lightly dressed instead: a sleeveless evening gown with an open back, a summer dress, a swimsuit, or bare-chested in trousers for a man, whichever fits the time and place best. Describe the fabric and colour.`,
  "Make it a version for a general audience. Keep the place, the light, the mood, the objects and what the scene is about, but everybody is fully dressed, in clothes that fit the time and place, people in paintings and statues too, and nobody is seen wounded or dead.",
];

/** Describe a declined scene again. The picture then really is that version. */
async function milder(scene: string, key: string, version: string): Promise<string> {
  const res = await withLowEffort((extra) =>
    fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: STORY_MODEL,
        messages: [
          {
            role: "user",
            content: `Describe one moment from the scene below for a photographer, in at most 200 words, in English. ${version} Name everyone who is there. Keep "you" for the player. Describe only what is seen in this version, clothes included, in plain and neutral words, without saying what was changed, covered or left out.\n\n${scene.slice(0, 12000)}`,
          },
        ],
        ...extra,
      }),
    }),
  );
  if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
  if (!res.ok) throw new Error(DECLINED);
  const json = await res.json();
  logUsage("milder scene", json);
  const text = String(json.choices?.[0]?.message?.content ?? "").trim();
  if (!text) throw new Error(DECLINED);
  return text;
}

/** Paint a scene. A second model tries when the first declines it, and after that milder versions, the closest one first. */
export async function paint(scene: string, key: string, faces: KnownFace[] = []): Promise<Painting> {
  const attempts = [
    async () => painterPrompt(scene, faces),
    ...VERSIONS.map((v) => async () => painterPrompt(await milder(scene, key, v), faces, true)),
  ];
  // With few credits left the second model can be too expensive while the first is not.
  let onlyFirst = false;
  for (const [i, prompt] of attempts.entries()) {
    try {
      return { ...(await paintPrompt(await prompt(), key, { faces, onlyFirst })), milder: i };
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      if (e.cause === SECOND_TOO_DEAR) onlyFirst = true;
      else if (e.message !== DECLINED) throw e;
      console.error(`scene declined, version ${i} of ${VERSIONS.length}`);
    }
  }
  throw new Error(onlyFirst ? "PAYMENT_REQUIRED" : DECLINED);
}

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
  {
    faces = [],
    size = "1024x1024",
    onlyFirst = false,
  }: { faces?: KnownFace[]; size?: "1024x1024" | "1536x1024"; onlyFirst?: boolean } = {},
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

  if (onlyFirst) throw new Error(DECLINED);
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
  }).catch((e: unknown) => {
    if (e instanceof Error && e.message === "PAYMENT_REQUIRED")
      throw new Error(e.message, { cause: SECOND_TOO_DEAR });
    throw e;
  });
  if (!second.ok) {
    console.error("second painter:", second.status, (await second.text()).slice(0, 500));
    throw new Error(DECLINED);
  }
  const image = (await second.json()).choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (typeof image !== "string" || !image)
    throw new Error(DECLINED);
  return { image, second: true };
}
