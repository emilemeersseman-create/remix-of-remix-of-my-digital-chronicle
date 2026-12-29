import { headOval, type Mouth } from "./talking-photo";

/** The square part of a picture to keep, in the picture's own pixels. */
export interface Crop {
  x: number;
  y: number;
  side: number;
}

/** The biggest square, cut a little above the middle, where a face usually is. */
export function startCrop(width: number, height: number): Crop {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) * 0.25, side };
}

/** Keep the square inside the picture. */
export function fitCrop(crop: Crop, width: number, height: number): Crop {
  const side = Math.min(crop.side, width, height);
  const inside = (at: number, length: number) => Math.min(Math.max(0, at), length - side);
  return { x: inside(crop.x, width), y: inside(crop.y, height), side };
}

/** A square with the whole head in it, and some room around it. */
export function cropAround(face: Mouth, width: number, height: number): Crop {
  const head = headOval(face);
  const middle = head.x * width;
  // Measured from the height alone, because the picture may be much wider than it is high.
  const side = head.ry * height * 2.4;
  // A little more room below than above, for the shoulders.
  return fitCrop({ x: middle - side / 2, y: head.y * height - side * 0.47, side }, width, height);
}

/** Pictures cut out very small are enlarged to this, so that they stay smooth. */
const SMALLEST = 448;

/** A square JPEG of a picture: the part the player chose, or the usual one. */
export async function squarePicture(
  source: Blob | string,
  size: number,
  chosen?: Crop,
): Promise<string> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error("That picture could not be opened. Choose a JPEG, PNG, WebP or GIF picture.");
  }
  const { x, y, side } = chosen
    ? fitCrop(chosen, bitmap.width, bitmap.height)
    : startCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, Math.max(SMALLEST, Math.round(side)));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, x, y, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}
