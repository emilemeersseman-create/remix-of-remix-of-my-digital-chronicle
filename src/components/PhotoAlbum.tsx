import { useMemo, useState } from "react";
import { BigPicture } from "@/components/BigPicture";
import { album, usePainting } from "@/lib/album";
import { chapters, withoutPainting } from "@/lib/paintings";
import { storage } from "@/lib/storage";
import type { Campaign, Painting } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onGoTo: (messageId: string) => void;
}

const LINK = "text-[13px] text-gold-soft hover:text-gold hover:underline";
const title = (s: string) => s.replace(/^./, (l) => l.toUpperCase());

function Photo({ painting, onGoTo, onRemove }: { painting: Painting; onGoTo?: () => void; onRemove: () => void }) {
  const url = usePainting(painting);
  const [sure, setSure] = useState(false);
  const about = [painting.where, painting.when].filter(Boolean).join(". ");
  return (
    <figure className="min-w-0">
      {url ? (
        <BigPicture src={url} alt={about || "Painted scene"} className="block aspect-square w-full rounded border border-gold/30" />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded border border-border bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
          {url === null &&
            "This picture is not in this browser. If you had backups on, turn on the same folder under Backup and open the album again."}
        </div>
      )}
      <figcaption className="mt-2">
        <div className="break-words font-serif text-lg leading-tight text-foreground">{painting.where || "Somewhere"}</div>
        {painting.when && <div className="text-[13px] text-muted-foreground">{painting.when}</div>}
        {!!painting.faces?.length && (
          <div className="text-[13px] text-muted-foreground">With {new Intl.ListFormat("en").format(painting.faces)}</div>
        )}
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
          {sure ? (
            <>
              <button type="button" className="text-[13px] text-destructive hover:underline" onClick={onRemove}>
                Remove for good
              </button>
              <button type="button" className={LINK} onClick={() => setSure(false)}>
                Keep it
              </button>
            </>
          ) : (
            <>
              {onGoTo && (
                <button type="button" className={LINK} onClick={onGoTo}>
                  Go to the scene
                </button>
              )}
              {url && (
                <a href={url} download={painting.file} className={LINK}>
                  Download
                </a>
              )}
              <button type="button" className={LINK} onClick={() => setSure(true)}>
                Remove
              </button>
            </>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

/** Every picture painted in this campaign, by chapter, and the faces and places at the end. */
export function PhotoAlbum({ campaign, onChange, onGoTo }: Props) {
  const { paintings = [], messages, portraits, places } = campaign;
  const parts = useMemo(() => chapters(paintings), [paintings]);
  const there = useMemo(() => new Set(messages.map((m) => m.id)), [messages]);
  const extra = [
    {
      title: "Portraits",
      shape: "aspect-square",
      grid: "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6",
      pictures: Object.entries(portraits ?? {}).filter(([, p]) => p.from === "painted"),
    },
    {
      title: "Places",
      shape: "aspect-[25/9]",
      grid: "sm:grid-cols-2 lg:grid-cols-3",
      pictures: Object.entries(places ?? {}),
    },
  ].filter((e) => e.pictures.length > 0);

  const remove = (p: Painting) => {
    onChange((c) => withoutPainting(c, p.id));
    void album.forget([p], storage.list());
  };

  return (
    <div className="h-full space-y-10 overflow-y-auto pr-2">
      {parts.length === 0 && (
        <p className="max-w-prose font-serif text-lg text-muted-foreground">
          No scenes here yet. Press "Illustrate this scene" under a reply, and the picture is kept here. Pictures from
          before the album existed were not saved, so those can't be brought back.
        </p>
      )}
      {parts.map((chapter, i) => (
        <section key={`${chapter.title}-${i}`} aria-label={chapter.title}>
          <h3 className="mb-4 border-b border-border pb-2 text-2xl font-medium text-foreground">{chapter.title}</h3>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {chapter.paintings.map((p) => (
              <Photo
                key={p.id}
                painting={p}
                onGoTo={there.has(p.messageId) ? () => onGoTo(p.messageId) : undefined}
                onRemove={() => remove(p)}
              />
            ))}
          </div>
        </section>
      ))}
      {extra.map((e) => (
        <section key={e.title} aria-label={e.title}>
          <h3 className="mb-4 border-b border-border pb-2 text-2xl font-medium text-foreground">{e.title}</h3>
          <div className={`grid gap-4 ${e.grid}`}>
            {e.pictures.map(([name, { image }]) => (
              <figure key={name} className="min-w-0">
                <BigPicture src={image} alt={name} className={`block w-full rounded border border-gold/30 ${e.shape}`} />
                <figcaption className="mt-1.5 break-words font-serif text-base leading-tight text-foreground">
                  {e.title === "Portraits" ? name.replace(/(^|[\s-])\p{L}/gu, (l) => l.toUpperCase()) : title(name)}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
