import type { Eye, Mouth, Point } from "./talking-photo";

// Google's MediaPipe finds 478 points in a face, inside the browser. The picture never leaves
// the computer and it costs no credits. It is loaded only when a new picture has to be read.
const VERSION = "1.5.0";
const LIBRARY = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

interface Finder {
  detect(image: ImageBitmap): { faceLandmarks: { x: number; y: number }[][] };
}
interface Library {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  FaceLandmarker: { createFromOptions(files: unknown, options: object): Promise<Finder> };
}

let loading: Promise<Finder> | undefined;

function load(): Promise<Finder> {
  loading ??= (async () => {
    const url = `${LIBRARY}/vision_bundle.mjs`;
    const library = (await import(/* @vite-ignore */ url)) as Library;
    const files = await library.FilesetResolver.forVisionTasks(`${LIBRARY}/wasm`);
    return library.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
      runningMode: "IMAGE",
      numFaces: 1,
    });
  })();
  // After a failure, for example without internet, the next picture tries again.
  loading.catch(() => (loading = undefined));
  return loading;
}

// The numbers of the points, from left to right in the picture.
const LIPS_UPPER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308];
const LIPS_LOWER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
const CORNERS = [61, 291];
const EYES = [
  { upper: [33, 246, 161, 160, 159, 158, 157, 173, 133], lower: [33, 7, 163, 144, 145, 153, 154, 155, 133] },
  { upper: [362, 398, 384, 385, 386, 387, 388, 466, 263], lower: [362, 382, 381, 380, 374, 373, 390, 249, 263] },
];

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** What the app needs to know, from all the points of a face. */
export function readPoints(points: { x: number; y: number }[]): Mouth {
  const at = (i: number): Point => [round(points[i].x), round(points[i].y)];
  const line = LIPS_UPPER.map((u, i): Point => {
    const [a, b] = [at(u), at(LIPS_LOWER[i])];
    return [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)];
  });
  const [left, right] = CORNERS.map(at);
  return {
    x: round((left[0] + right[0]) / 2),
    y: line[5][1],
    width: round(Math.abs(right[0] - left[0])),
    line,
    eyes: EYES.map(({ upper, lower }): Eye => ({ upper: upper.map(at), lower: lower.map(at) })),
  };
}

/**
 * Where the lips and eyes are in a picture, or null when there is no face in it.
 * Fails when the finder could not be loaded.
 */
export async function findFace(image: string): Promise<Mouth | null> {
  const finder = await load();
  const bitmap = await createImageBitmap(await (await fetch(image)).blob());
  const [points] = finder.detect(bitmap).faceLandmarks;
  bitmap.close();
  return points ? readPoints(points) : null;
}
