const GATEWAY = "https://ai.gateway.lovable.dev/v1";

/** Paints first. Good and cheap at medium quality; high costs about four times as much. */
const PAINTER = "openai/gpt-image-2.5-flare";
const QUALITY = "medium";
/** Steps in when the first declines. Costs about twice as much, but rarely refuses fights or crime. */
const SECOND_PAINTER = "google/gemini-3.1-flash-lite-image";

export interface Painting {
  /** A data URL. */
  image: string;
  /** True when the first painter declined the scene. */
  second: boolean;
}

export function painterPrompt(scene: string): string {
  return [
    "Paint one moment from the fictional story below as a richly detailed, cinematic illustration with natural light, period-accurate clothing and buildings, and expressive faces.",
    "Choose the most striking visible moment. Show only what the text states or what its time and place imply; do not add other characters or move it elsewhere.",
    "Everyone shown is an adult and dressed. Where the story is violent or criminal, show it like a film still suited to a general audience: tension, movement and faces, without blood or wounds. Where it is romantic or intimate, show closeness only: a look, a touch, an embrace or a kiss.",
    "No text, captions, speech bubbles or interface in the image.",
    scene.slice(0, 12000),
  ].join("\n\n");
}

async function call(path: string, key: string, body: unknown): Promise<Response> {
  const res = await fetch(`${GATEWAY}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
  return res;
}

/** Paint a scene, and let a second model try when the first declines it. */
export const paint = (scene: string, key: string): Promise<Painting> =>
  paintPrompt(painterPrompt(scene), key);

/** Make a picture from a finished prompt, with the second model as a fallback. */
export async function paintPrompt(prompt: string, key: string): Promise<Painting> {
  const first = await call("images/generations", key, {
    model: PAINTER,
    prompt,
    quality: QUALITY,
    size: "1024x1024",
    n: 1,
    // OpenAI's own setting for less strict filtering. Its hard limits still apply.
    moderation: "low",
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
    messages: [{ role: "user", content: prompt }],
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
