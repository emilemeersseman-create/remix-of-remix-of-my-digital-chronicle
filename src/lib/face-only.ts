import { findFace } from "./face-finder";
import type { KnownFace } from "./painter";
import { fitCrop, squarePicture, type Crop } from "./square";
import { headOval, type Mouth } from "./talking-photo";

/** A square from above the hair to just under the chin, in a square picture of this size. */
export function headCrop(face: Mouth, size: number): Crop {
  const head = headOval(face);
  // In a face, the chin lies nearly twice as far below the eyes as the mouth does.
  const eyes = head.y - head.ry * 0.064;
  const chin = (eyes + head.ry * 0.76) * size;
  const side = Math.min(head.ry * 1.8 * size, chin);
  return fitCrop({ x: head.x * size - side / 2, y: chin - side, side }, size, size);
}

const cut = new Map<string, Promise<string>>();

async function cutOut(image: string): Promise<string> {
  const face = await findFace(image);
  if (!face) return image;
  const bitmap = await createImageBitmap(await (await fetch(image)).blob());
  const size = bitmap.width;
  bitmap.close();
  return squarePicture(image, 448, headCrop(face, size));
}

/**
 * Portraits without the clothes. The painter would copy those, although the
 * scene says what people wear. A face that isn't found stays as it is.
 */
export function facesOnly(faces: KnownFace[]): Promise<KnownFace[]> {
  return Promise.all(
    faces.map(async (f) => {
      if (!cut.has(f.image)) cut.set(f.image, cutOut(f.image));
      const image = await cut.get(f.image)!.catch((e) => {
        console.error("a portrait was sent with the clothes in it:", e);
        cut.delete(f.image);
        return f.image;
      });
      return { ...f, image };
    }),
  );
}
