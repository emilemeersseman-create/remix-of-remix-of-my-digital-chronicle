import { useState } from "react";
import { BigPicture } from "@/components/BigPicture";
import { album, usePainting } from "@/lib/album";
import { collection, useCollection } from "@/lib/picture-collection";
import { storage } from "@/lib/storage";
import type { BoxPicture } from "@/lib/types";

const LINK = "text-[13px] text-gold-soft hover:text-gold hover:underline";
/** From this many pictures on, there is a box to search the notes. */
const MANY = 9;

function Kept({ picture, here, onUse, onDelete }: { picture: BoxPicture; here: boolean; onUse: () => void; onDelete: () => void }) {
  const url = usePainting(picture);
  const [sure, setSure] = useState(false);
  return (
    <li className="min-w-0 space-y-2">
      {url ? (
        <BigPicture src={url} alt={picture.note || "Your picture"} className="block aspect-[4/3] w-full rounded border border-gold/30" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded border border-border bg-secondary/40 p-3 text-center text-[13px] text-muted-foreground">
          {url === null && "Not in this browser. Turn on your backup folder to see it."}
        </div>
      )}
      <p className="line-clamp-3 break-words font-serif text-base text-foreground" title={picture.note}>
        {picture.note.trim() || <span className="text-muted-foreground">No note yet</span>}
      </p>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {sure ? (
          <>
            <span>Campaigns that use it keep it.</span>
            <button type="button" className="text-destructive hover:underline" onClick={onDelete}>
              Delete
            </button>
            <button type="button" className={LINK} onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            {here ? (
              <span>In this campaign</span>
            ) : (
              <button type="button" className={LINK} onClick={onUse}>
                Use in this campaign
              </button>
            )}
            <button type="button" className={LINK} onClick={() => setSure(true)}>
              Delete
            </button>
          </>
        )}
      </div>
    </li>
  );
}

/** Every picture the player ever added, with its note, to use in this campaign too. */
export function PictureCollection({ box, onUse }: { box: BoxPicture[]; onUse: (p: BoxPicture) => void }) {
  const pictures = useCollection();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const wanted = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = pictures.filter((p) => wanted.every((w) => p.note.toLowerCase().includes(w)));

  const remove = async (p: BoxPicture) => {
    try {
      await collection.remove(p.id);
      await album.forget([p], storage.list());
    } catch (e) {
      console.error("a picture stayed in the collection:", e);
      setError("That picture could not be deleted. Try again.");
    }
  };

  return (
    <section aria-label="My collection" className="space-y-4 rounded border border-gold/30 bg-secondary/20 p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 className="font-serif text-xl text-foreground">My collection</h3>
        <span className="text-[13px] text-muted-foreground">
          Every picture you add is kept here with its latest note, for all your campaigns.
        </span>
        {pictures.length >= MANY && (
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search the notes"
            placeholder="Search the notes"
            className="w-56 rounded border border-border bg-input px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none"
          />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {found.length === 0 && <p className="text-sm text-muted-foreground">No note has those words.</p>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        {[...found].reverse().map((p) => (
          <Kept key={p.id} picture={p} here={box.some((b) => b.id === p.id)} onUse={() => onUse(p)} onDelete={() => void remove(p)} />
        ))}
      </ul>
    </section>
  );
}
