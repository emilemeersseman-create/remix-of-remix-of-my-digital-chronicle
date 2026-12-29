import type { Light, Scene } from "./scene";
import type { Campaign, PaintedPlace } from "./types";

/** "The Fish market, Antwerp" -> "fish market" */
export const placeKey = (where: string): string =>
  where
    .split(/[,;(–—]| - /)[0]
    .toLowerCase()
    .replace(/^\s*(the|a|an|de|het|een)\s+/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The painted view of a place, also when the story now names it a little differently. */
export function paintedPlace(c: Pick<Campaign, "places">, where: string): PaintedPlace | undefined {
  const key = placeKey(where);
  if (!key || !c.places) return undefined;
  if (c.places[key]) return c.places[key];
  const near = Object.keys(c.places).filter((k) => {
    const [short, long] = k.length < key.length ? [k, key] : [key, k];
    return short.includes(" ") && ` ${long} `.includes(` ${short} `);
  });
  return near.length === 1 ? c.places[near[0]] : undefined;
}

export const withPlace = (c: Campaign, where: string, place: PaintedPlace): Campaign => ({
  ...c,
  drawnPlaces: undefined,
  places: { ...c.places, [placeKey(where)]: place },
});

const TIMES: Record<Light, string> = {
  morning: "early morning, soft low sunlight",
  day: "daytime",
  evening: "evening, just after sunset, lamps lit",
  night: "night, moonlight and lamplight",
};

/** What the painter needs to know about a place. Never what happens there. */
export function placeForPainter({ setup, world }: Pick<Campaign, "setup" | "world">, scene: Scene) {
  return [
    `The place: ${scene.where}`,
    setup.setting && `Part of: ${setup.setting}`,
    `When: ${world.currentDate || setup.era}`,
    `Light: ${TIMES[scene.light]}`,
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 3000);
}

const BRIGHT: Record<Light, number> = { day: 1, morning: 0.9, evening: 0.62, night: 0.42 };

/** Make a picture painted at one time of day fit another. */
export function lightFilter(painted: Light, now: Light): string | undefined {
  if (painted === now) return undefined;
  const change = Math.min(1.35, Math.max(0.42, BRIGHT[now] / BRIGHT[painted]));
  const tone = { night: "saturate(0.65) hue-rotate(-8deg)", evening: "sepia(0.25) saturate(1.1)", morning: "sepia(0.12)", day: "" };
  return `brightness(${change.toFixed(2)}) ${tone[now]}`.trim();
}

/** The middle band of a picture as a JPEG, small enough to keep inside the campaign. */
export async function bandOf(source: string): Promise<string> {
  const bitmap = await createImageBitmap(await (await fetch(source)).blob());
  const width = Math.min(1536, bitmap.width);
  const cut = Math.min(bitmap.height, Math.round(bitmap.width * 0.36));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((cut * width) / bitmap.width);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  context.drawImage(bitmap, 0, (bitmap.height - cut) / 2, bitmap.width, cut, 0, 0, width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}
