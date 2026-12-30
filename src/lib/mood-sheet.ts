import { findFace } from "./face-finder";
import { cropAround, fitCrop, squarePicture, startCrop, type Crop } from "./square";
import type { Mouth, Point } from "./talking-photo";
import type { FaceMood, MoodPictures } from "./types";

// All moods of a face are painted together in one picture, because that costs about as much as
// one picture and keeps the faces alike. The app then cuts it up in the browser.

const COLUMNS = 3;
const ROWS = 2;
/** What each part shows, from left to right and top to bottom. The neutral one only sets the example. */
export const SHEET: (FaceMood | null)[] = [null, "happy", "sad", "angry", "afraid", "flirty"];
/** Pictures are kept inside the campaign, so they are small. */
const SIZE = 448;

export function moodsPrompt(flirty: boolean): string {
  return [
    "The reference picture shows an invented character from a story. Make one image with six portraits of this same person, in a grid of three columns and two rows. The six parts are exactly equal in size and fill the whole image from edge to edge, without gaps, borders, lines, numbers or text.",
    "It is one photo session. In every part it is clearly the same individual as in the reference picture: the same bone structure and face shape, eyes, eyebrows, nose, mouth, jaw, skin tone, age, marks, hair colour, hairline and hairstyle. Do not beautify, smooth or make younger. Clothes, background, light and the way the picture is made stay as in the reference picture: a photograph stays a photograph, a painting stays a painting.",
    "The framing is the same in every part: head and shoulders, the face in the middle at the same size, with the whole head and some room around it inside that part. The person faces the camera with the head upright and looks into the lens. No hands.",
    "Only the expression differs. It shows in the eyes, the eyebrows, the cheeks and the mouth, clearly enough to be recognised in a very small picture, and still natural, as a good film actor would do it. The lips are closed in every part.",
    [
      "Top row, from left to right:",
      "1. Neutral: calm and relaxed.",
      "2. Happy: a warm, closed-mouth smile that reaches the eyes.",
      "3. Sad: wet eyes, the inner ends of the eyebrows raised, the corners of the mouth down.",
      "Bottom row, from left to right:",
      "4. Angry: a hard stare, lowered eyebrows drawn together, lips pressed tight.",
      "5. Afraid: wide eyes, raised and tense eyebrows, a tense mouth.",
      flirty
        ? "6. Flirty: a playful half-smile and one eyebrow slightly raised. If the person looks younger than twenty, a friendly smile instead."
        : "6. Neutral again, the same as 1.",
    ].join("\n"),
  ].join("\n\n");
}

/** The parts of a sheet, a little smaller than they are, so that nothing of a neighbour shows. */
export function sheetParts(width: number, height: number) {
  const w = width / COLUMNS;
  const h = height / ROWS;
  const edge = Math.min(w, h) * 0.012;
  return SHEET.map((mood, i) => ({
    mood,
    x: Math.round((i % COLUMNS) * w + edge),
    y: Math.round(Math.floor(i / COLUMNS) * h + edge),
    width: Math.round(w - 2 * edge),
    height: Math.round(h - 2 * edge),
  }));
}

/** The middle of the eyes and the distance between them. Expressions hardly change either. */
function eyesOf({ eyes = [] }: Mouth, width: number, height: number) {
  if (eyes.length < 2) return null;
  const [a, b] = eyes.map(({ upper }) => {
    const [from, to] = [upper[0], upper[upper.length - 1]];
    return { x: ((from[0] + to[0]) / 2) * width, y: ((from[1] + to[1]) / 2) * height };
  });
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(b.x - a.x, b.y - a.y) };
}

/** The square in which a face sits just like in the normal picture, so that it doesn't jump when the mood changes. */
export function cropLike(normal: Mouth | null, face: Mouth, width: number, height: number): Crop {
  const wanted = normal && eyesOf(normal, 1, 1);
  const eyes = eyesOf(face, width, height);
  if (!wanted || !eyes || wanted.apart < 0.02) return cropAround(face, width, height);
  const side = eyes.apart / wanted.apart;
  // Without enough room around it, the face stays a little bigger, but in the same place.
  const most = Math.min(
    side,
    eyes.x / wanted.x,
    (width - eyes.x) / (1 - wanted.x),
    eyes.y / wanted.y,
    (height - eyes.y) / (1 - wanted.y),
  );
  return fitCrop(
    { x: eyes.x - wanted.x * most, y: eyes.y - wanted.y * most, side: most },
    width,
    height,
  );
}

/** Where the lips and eyes are after a picture of this size was cut to a square. */
export function mouthInCrop(mouth: Mouth, crop: Crop, width: number, height: number): Mouth {
  const move = ([x, y]: Point): Point => [
    (x * width - crop.x) / crop.side,
    (y * height - crop.y) / crop.side,
  ];
  const [x, y] = move([mouth.x, mouth.y]);
  return {
    x,
    y,
    width: (mouth.width * width) / crop.side,
    line: mouth.line?.map(move),
    eyes: mouth.eyes?.map((e) => ({ upper: e.upper.map(move), lower: e.lower.map(move) })),
  };
}

/** One part of a picture, as a picture of its own. */
function cutPart(from: ImageBitmap, at: { x: number; y: number; width: number; height: number }) {
  const canvas = document.createElement("canvas");
  canvas.width = at.width;
  canvas.height = at.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  context.drawImage(from, at.x, at.y, at.width, at.height, 0, 0, at.width, at.height);
  return canvas.toDataURL("image/png");
}

/** Cut a painted sheet into pictures. A part without a face in it is left out. */
export async function cutSheet(
  sheet: string,
  normal: string,
  wanted: FaceMood[],
): Promise<MoodPictures> {
  const bitmap = await createImageBitmap(await (await fetch(sheet)).blob());
  const parts = sheetParts(bitmap.width, bitmap.height).filter(
    (p) => p.mood && wanted.includes(p.mood),
  );
  // Without the face finder, for example when it can't be downloaded, the middle of each part is taken.
  let finder = true;
  const find = (image: string) =>
    findFace(image).catch((e) => {
      console.error("the face finder could not be used:", e);
      finder = false;
      return null;
    });
  const usual = await find(normal);
  const moods: MoodPictures = {};
  for (const part of parts) {
    const image = cutPart(bitmap, part);
    const face = finder ? await find(image) : null;
    // A face the finder can't read in the normal picture either, such as a drawing, is not missing.
    if (usual && finder && !face) continue;
    const { width, height } = part;
    const crop = face ? cropLike(usual, face, width, height) : startCrop(width, height);
    moods[part.mood!] = {
      image: await squarePicture(image, SIZE, crop),
      from: "painted",
      ...(face && { mouth: mouthInCrop(face, crop, width, height) }),
    };
  }
  bitmap.close();
  return moods;
}

/** A picture of the player's own for one mood. */
export async function ownMood(file: Blob, crop: Crop): Promise<MoodPictures[FaceMood]> {
  const image = await squarePicture(file, SIZE, crop);
  const mouth = await findFace(image).catch((e) => {
    console.error("the face finder could not be used:", e);
    return null;
  });
  return { image, from: "uploaded", ...(mouth && { mouth }) };
}
