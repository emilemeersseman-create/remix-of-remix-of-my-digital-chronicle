import { useEffect, useState } from "react";
import { findFace } from "@/lib/face-finder";
import { pictureMark } from "@/lib/picture-mark";
import type { Mouth } from "@/lib/talking-photo";

/** Pictures that were already searched in this visit. Null when there is no face in one. */
const found = new Map<string, Promise<Mouth | null>>();

/** Search a character's picture for lips and eyes. The browser does this, so it costs no credits. */
export function lipsIn(image: string): Promise<Mouth | null> {
  const mark = pictureMark(image);
  let search = found.get(mark);
  if (!search) {
    search = findFace(image).catch((e) => {
      console.error("the face finder could not be used:", e);
      // The picture stays still, and is tried again the next time they speak.
      found.delete(mark);
      return null;
    });
    found.set(mark, search);
  }
  return search;
}

/** Where the lips and eyes are in a picture, once they are found. */
export function useLips(image?: string): Mouth | undefined {
  const [lips, setLips] = useState<{ image: string; mouth: Mouth | null }>();
  useEffect(() => {
    if (!image) return;
    let left = false;
    void lipsIn(image).then((mouth) => !left && setLips({ image, mouth }));
    return () => {
      left = true;
    };
  }, [image]);
  return (lips?.image === image && lips?.mouth) || undefined;
}
