import { useEffect, useState } from "react";
import { backup } from "./backup";
import { albumDb } from "./browser-db";
import type { Campaign, Painting } from "./types";

/** As a JPEG, which takes about a fifth of the room of what the painter sends. */
async function asJpeg(source: string): Promise<Blob> {
  const bitmap = await createImageBitmap(await (await fetch(source)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare pictures.");
  context.drawImage(bitmap, 0, 0);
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

/** What a campaign file carries besides the campaign: its painted scenes, by id. */
interface WithPictures {
  paintings?: Painting[];
  albumPictures?: Record<string, string>;
}

/** The painted scenes themselves. Which ones there are is kept in the campaign. */
export const album = {
  async keep(id: string, image: string) {
    await albumDb.put("pictures", id, await asJpeg(image));
  },

  /** From this browser, or else from the backup folder. Null when it is in neither. */
  async load({ id, file }: Pick<Painting, "id" | "file">): Promise<Blob | null> {
    const kept = await albumDb.get("pictures", id).catch(() => null);
    if (kept instanceof Blob) return kept;
    const saved = await backup.picture(file);
    if (saved) await albumDb.put("pictures", id, saved).catch(() => {});
    return saved;
  },

  /** Remove pictures that no campaign shows any more. A "what if" path shares those of its original. */
  forget(gone: Painting[], left: Campaign[]) {
    const used = new Set(left.flatMap((c) => c.paintings ?? []).map((p) => p.id));
    for (const { id } of gone)
      if (!used.has(id))
        void albumDb.remove("pictures", id).catch((e) => console.error("a picture stayed behind:", e));
  },

  /** A campaign with its pictures inside, for a file that must work in any browser. */
  async pack<C extends Campaign>(c: C): Promise<C> {
    if (!c.paintings?.length) return c;
    const albumPictures: Record<string, string> = {};
    for (const p of c.paintings) {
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

/** The address of a painted scene, undefined while it is looked up, null when it is lost. */
export function usePainting(painting?: Painting): string | null | undefined {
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
