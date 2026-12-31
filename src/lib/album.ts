import { useEffect, useState } from "react";
import { backup } from "./backup";
import { albumDb } from "./browser-db";
import { collection } from "./picture-collection";
import type { Campaign, Painting } from "./types";

/** As a JPEG, which takes about a fifth of the room of what the painter sends. */
async function asJpeg(source: Blob, longest = Infinity): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  // A JPEG has no see-through parts; without this they turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/jpeg", 0.9),
  );
}

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** A picture that is kept here: a painted scene, or one of the player's own from the box. */
export type Kept = Pick<Painting, "id" | "file">;

/** Every picture of a campaign that is kept here. */
export const keptPictures = (c: Pick<Campaign, "paintings" | "box">): Kept[] => [...(c.paintings ?? []), ...(c.box ?? [])];

/** Longest side, in pixels, of the player's own pictures. */
const OWN_SIZE = 1920;

/** What a campaign file carries besides the campaign: its pictures, by id. */
interface WithPictures {
  albumPictures?: Record<string, string>;
}

/** The pictures themselves. Which ones there are is kept in the campaign. */
export const album = {
  async keep(id: string, image: string) {
    await albumDb.put("pictures", id, await asJpeg(await (await fetch(image)).blob()));
  },

  /** Keep a picture the player added, not larger than a screen needs. */
  async keepOwn(id: string, picture: Blob) {
    await albumDb.put("pictures", id, await asJpeg(picture, OWN_SIZE));
  },

  /** From this browser, or else from the backup folder. Null when it is in neither. */
  async load({ id, file }: Kept): Promise<Blob | null> {
    const kept = await albumDb.get("pictures", id).catch(() => null);
    if (kept instanceof Blob) return kept;
    const saved = await backup.picture(file);
    if (saved) await albumDb.put("pictures", id, saved).catch(() => {});
    return saved;
  },

  /** Remove pictures that no campaign shows any more and that are not in the collection. A "what if" path shares those of its original. */
  async forget(gone: Kept[], left: Campaign[]) {
    if (!gone.length) return;
    const collected = await collection.all().catch(() => null);
    if (!collected) return;
    const used = new Set([...left.flatMap(keptPictures), ...collected].map((p) => p.id));
    for (const { id } of gone)
      if (!used.has(id))
        void albumDb.remove("pictures", id).catch((e) => console.error("a picture stayed behind:", e));
  },

  /** A campaign with its pictures inside, for a file that must work in any browser. */
  async pack<C extends Campaign>(c: C): Promise<C> {
    const pictures = keptPictures(c);
    if (!pictures.length) return c;
    const albumPictures: Record<string, string> = {};
    for (const p of pictures) {
      const blob = await album.load(p);
      if (blob) albumPictures[p.id] = await asDataUrl(blob);
    }
    return { ...c, albumPictures };
  },

  /** Take the pictures out of campaigns from a file, and keep them in this browser. */
  async unpack(campaigns: unknown) {
    for (const c of (Array.isArray(campaigns) ? campaigns : [campaigns]) as (WithPictures | null)[]) {
      if (!c || typeof c !== "object" || !c.albumPictures) continue;
      for (const [id, image] of Object.entries(c.albumPictures))
        if (typeof image === "string" && image.startsWith("data:image/"))
          await albumDb.put("pictures", id, await (await fetch(image)).blob());
      delete c.albumPictures;
    }
  },
};

/** The address of a kept picture, undefined while it is looked up, null when it is lost. */
export function usePainting(painting?: Kept): string | null | undefined {
  const [found, setFound] = useState<{ id: string; url: string | null }>();
  const id = painting?.id;
  const file = painting?.file ?? "";
  useEffect(() => {
    if (!id) return;
    let url: string | null = null;
    let left = false;
    void album
      .load({ id, file })
      .catch(() => null)
      .then((blob) => {
        if (left) return;
        url = blob && URL.createObjectURL(blob);
        setFound({ id, url });
      });
    return () => {
      left = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, file]);
  return found && found.id === id ? found.url : undefined;
}
