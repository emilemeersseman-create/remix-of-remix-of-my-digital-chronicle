import type { NarratorFace } from "./narrator-face";
import type { Mouth } from "./talking-photo";

export type PicturedFace = Exclude<NarratorFace, { kind: "drawn" }>;

const MARK = "chronicle-narrator:";
const START = "data:image/jpeg;base64,";

const toBytes = (dataUrl: string) =>
  Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));

function toDataUrl(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return START + btoa(text);
}

/**
 * The narrator as a normal JPEG that any program can open. A comment inside it
 * says where her lips are, so that loading it needs no AI.
 */
export function narratorFile(face: PicturedFace): Uint8Array<ArrayBuffer> {
  const picture = toBytes(face.image);
  const note = new TextEncoder().encode(
    MARK + JSON.stringify({ kind: face.kind, mouth: face.mouth }),
  );
  const file = new Uint8Array(picture.length + note.length + 4);
  file.set(picture.subarray(0, 2));
  file.set([0xff, 0xfe, (note.length + 2) >> 8, (note.length + 2) & 255], 2);
  file.set(note, 6);
  file.set(picture.subarray(2), 6 + note.length);
  return file;
}

/** The face in such a file, or null when it is not a JPEG. Without the comment it is a picture that can't speak yet. */
export function narratorFromFile(file: Uint8Array): PicturedFace | null {
  if (file[0] !== 0xff || file[1] !== 0xd8) return null;
  const plain: PicturedFace = { kind: "photo", image: toDataUrl(file) };
  if (file[2] !== 0xff || file[3] !== 0xfe) return plain;
  const end = 4 + file[4] * 256 + file[5];
  const note = new TextDecoder().decode(file.subarray(6, end));
  if (!note.startsWith(MARK)) return plain;
  const picture = new Uint8Array(file.length - end + 2);
  picture.set(file.subarray(0, 2));
  picture.set(file.subarray(end), 2);
  const image = toDataUrl(picture);
  try {
    const { kind, mouth } = JSON.parse(note.slice(MARK.length)) as { kind: string; mouth?: Mouth };
    const known = mouth && [mouth.x, mouth.y, mouth.width].every((n) => n > 0 && n < 1);
    if (!known) return { kind: "photo", image };
    return { kind: kind === "painted" ? "painted" : "photo", image, mouth };
  } catch {
    return { kind: "photo", image };
  }
}

/** The same picture always gets the same name, so saving it twice leaves one file. */
export function narratorFileName(face: PicturedFace): string {
  let hash = 5381;
  for (let i = 0; i < face.image.length; i++) hash = (hash * 33 + face.image.charCodeAt(i)) >>> 0;
  return `narrator-${hash.toString(16).padStart(8, "0")}.jpg`;
}

export const isNarratorFile = (name: string) => /^narrator-.*\.jpe?g$/i.test(name);
