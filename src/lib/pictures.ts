import type { Picture } from "./types";

// Pictures live in IndexedDB, not localStorage: they would quickly fill the
// small localStorage quota that the campaigns themselves need.
const DB = "chronicle.pictures.v1";
const STORE = "pictures";

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Longest side, in pixels, of the copy the AI looks at. */
const AI_SIZE = 1024;

/** A smaller JPEG copy as a data URL, so sending it to the AI stays quick and cheap. */
async function shrink(blob: Blob): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, AI_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** Keep a picture in this browser. */
export async function addPicture(file: File): Promise<Picture> {
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, WebP or GIF picture.");
  }
  let dataUrl: string;
  try {
    dataUrl = await shrink(file);
  } catch {
    throw new Error("That picture could not be opened.");
  }
  const id = crypto.randomUUID();
  await withStore("readwrite", (store) => store.put(dataUrl, id));
  return { id, name: file.name };
}

/** The saved picture as a data URL, both for showing it and for the AI. */
export async function loadPicture(picture: Picture): Promise<string> {
  const dataUrl = await withStore<unknown>("readonly", (store) => store.get(picture.id));
  if (typeof dataUrl !== "string") throw new Error("Picture is not in this browser.");
  return dataUrl;
}

/** An added picture, to use as someone's portrait. */
export const loadForPortrait = loadPicture;
