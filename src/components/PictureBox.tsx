import { useEffect, useMemo, useRef, useState } from "react";
import { BigPicture } from "@/components/BigPicture";
import { PictureAttachment } from "@/components/PictureAttachment";
import { PictureCollection } from "@/components/PictureCollection";
import { Button } from "@/components/ui/button";
import { album, usePainting } from "@/lib/album";
import { NOTE_LENGTH, boxFile, changeBoxPicture, withBoxPicture, withoutBoxPicture } from "@/lib/picture-box";
import { collection, useCollection } from "@/lib/picture-collection";
import { pastedPictures } from "@/lib/pasted";
import { loadForPortrait } from "@/lib/pictures";
import { storage } from "@/lib/storage";
import { pictureKey, type BoxPicture, type Campaign, type Picture } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onGoTo: (messageId: string) => void;
}

const LINK = "text-[13px] text-gold-soft hover:text-gold hover:underline";
/** How long after the last key a note is saved. */
const PAUSE = 500;

/** The note under a picture. It is saved while typing, and when the window closes. */
function Note({ value, onSave }: { value: string; onSave: (note: string) => void }) {
  const [text, setText] = useState(value);
  const state = useRef({ text, saved: value, onSave });
  state.current.text = text;
  state.current.onSave = onSave;
  const save = () => {
    const now = state.current;
    if (now.text === now.saved) return;
    now.saved = now.text;
    now.onSave(now.text);
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const timer = setTimeout(() => saveRef.current(), PAUSE);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => () => saveRef.current(), []);
  return (
    <textarea
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      maxLength={NOTE_LENGTH}
      rows={3}
      aria-label="Note for the AI"
      placeholder="What it shows, and when it fits. For example: Clara's house. Only once she trusts me."
      className="w-full resize-y rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none"
    />
  );
}

function Item({
  picture,
  shown,
  collected,
  onEdit,
  onCollect,
  onRemove,
  onGoTo,
}: {
  picture: BoxPicture;
  /** The replies it came with, oldest first. */
  shown: string[];
  /** Is it in the collection for all campaigns? */
  collected: boolean;
  onEdit: (change: Partial<BoxPicture>) => void;
  onCollect: () => void;
  onRemove: () => void;
  onGoTo: (messageId: string) => void;
}) {
  const url = usePainting(picture);
  const [sure, setSure] = useState(false);
  const status = !picture.note.trim()
    ? "Needs a note before it can appear"
    : shown.length === 0
      ? "Waiting for its moment"
      : shown.length === 1
        ? "Shown once"
        : `Shown ${shown.length} times`;
  return (
    <li className="min-w-0 space-y-2">
      {url ? (
        <BigPicture src={url} alt={picture.note || "Your picture"} className="block aspect-[4/3] w-full rounded border border-gold/30" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded border border-border bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
          {url === null && "This picture is not in this browser. If you had backups on, turn on the same folder under Backup and open this page again."}
        </div>
      )}
      <Note value={picture.note} onSave={(note) => onEdit({ note })} />
      <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-foreground">
        <input
          type="checkbox"
          checked={!!picture.again}
          onChange={(e) => onEdit({ again: e.target.checked || undefined })}
          className="h-4 w-4 accent-gold"
        />
        May appear more than once
      </label>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {sure ? (
          <>
            <span>
              {shown.length > 0 && "It also disappears from the story. "}
              {collected && "It stays in your collection."}
            </span>
            <button type="button" className="text-destructive hover:underline" onClick={onRemove}>
              {collected ? "Remove from this campaign" : "Remove for good"}
            </button>
            <button type="button" className={LINK} onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <span>{status}</span>
            {shown.length > 0 && (
              <button type="button" className={LINK} onClick={() => onGoTo(shown.at(-1)!)}>
                Go to the scene
              </button>
            )}
            {!collected && (
              <button type="button" className={LINK} onClick={onCollect}>
                Save to my collection
              </button>
            )}
            <button type="button" className={LINK} onClick={() => setSure(true)}>
              Remove
            </button>
          </>
        )}
      </div>
    </li>
  );
}

/** The player's own pictures for the story. The AI goes by the notes and never sees the pictures. */
export function PictureBox({ campaign, onChange, onGoTo }: Props) {
  const { box = [], messages, setup, title } = campaign;
  const [adding, setAdding] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [earlierOpen, setEarlierOpen] = useState(false);
  const collected = useCollection();
  // A campaign without pictures starts with the choice from earlier ones.
  const [collectionOpen, setCollectionOpen] = useState(box.length === 0);
  const fileRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const at = new Map<string, string[]>();
    for (const m of messages) if (m.shown && !m.shown.hidden) at.set(m.shown.id, [...(at.get(m.shown.id) ?? []), m.id]);
    return at;
  }, [messages]);
  const earlier = useMemo(
    () => [
      ...new Map([...(setup.pictures ?? []), ...messages.flatMap((m) => m.pictures ?? [])].map((p) => [pictureKey(p), p])).values(),
    ],
    [setup.pictures, messages],
  );

  const collect = (saving: Promise<void>) =>
    void saving.catch((e) => {
      console.error("the collection was not saved:", e);
      setError("This campaign has the picture, but your collection could not be saved in this browser.");
    });

  const add = async (sources: { name: string; load: () => Promise<Blob> }[]) => {
    if (sources.length === 0 || adding) return;
    setAdding(true);
    setError("");
    const failed: string[] = [];
    for (const { name, load } of sources) {
      const id = crypto.randomUUID();
      try {
        await album.keepOwn(id, await load());
        const picture = { id, note: "", file: boxFile(title, name, id) };
        onChange((c) => withBoxPicture(c, picture));
        collect(collection.keep(picture));
      } catch (e) {
        console.error("a picture could not be added:", e);
        failed.push(name);
      }
    }
    if (failed.length > 0)
      setError(`Could not add ${failed.join(", ")}. Try a JPEG, PNG or WebP picture. If that fails too, this browser may be out of space.`);
    setAdding(false);
  };
  const addFiles = (files: File[]) => void add(files.map((f) => ({ name: f.name, load: async () => f })));
  const addEarlier = (p: Picture) =>
    void add([{ name: p.name, load: async () => (await fetch(await loadForPortrait(p))).blob() }]);

  const remove = (p: BoxPicture) => {
    onChange((c) => withoutBoxPicture(c, p.id));
    void album.forget([p], storage.list());
  };

  return (
    <div
      className={`h-full space-y-6 overflow-y-auto rounded pr-2 ${over ? "outline-dashed outline-2 -outline-offset-2 outline-gold" : ""}`}
      onPaste={(e) => addFiles(pastedPictures(e))}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <p className="max-w-prose font-serif text-lg text-muted-foreground">
        Add pictures for the story to use. When your note on one fits the scene, it appears under the reply, or a
        character gives it to you. The AI reads only your note and never looks at the picture.
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" variant="outline" disabled={adding} onClick={() => fileRef.current?.click()} className="border-gold/40 text-gold-soft">
          {adding ? "Adding…" : "Add pictures"}
        </Button>
        {earlier.length > 0 && (
          <button type="button" className={LINK} aria-expanded={earlierOpen} onClick={() => setEarlierOpen((o) => !o)}>
            {earlierOpen ? "Hide pictures you sent before" : "Use a picture you sent before"}
          </button>
        )}
        {collected.length > 0 && (
          <button type="button" className={LINK} aria-expanded={collectionOpen} onClick={() => setCollectionOpen((o) => !o)}>
            {collectionOpen ? "Hide my collection" : `Use one from my collection (${collected.length})`}
          </button>
        )}
        <span className="text-[13px] text-muted-foreground">You can also drop or paste them here.</span>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          aria-label="Picture files for the story"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            addFiles(files);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {collectionOpen && collected.length > 0 && (
        <PictureCollection
          box={box}
          onUse={(p) => onChange((c) => (c.box?.some((b) => b.id === p.id) ? c : withBoxPicture(c, { ...p })))}
        />
      )}
      {earlierOpen && earlier.length > 0 && (
        <ul className="flex flex-wrap gap-4">
          {earlier.map((p) => (
            <li key={pictureKey(p)} className="w-28 space-y-1 text-center">
              <PictureAttachment picture={p} compact />
              <button type="button" disabled={adding} className={`${LINK} disabled:opacity-50`} onClick={() => addEarlier(p)}>
                Add a copy
              </button>
            </li>
          ))}
        </ul>
      )}
      {box.length > 0 && (
        <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {[...box].reverse().map((p) => (
            <Item
              key={p.id}
              picture={p}
              shown={shown.get(p.id) ?? []}
              collected={collected.some((x) => x.id === p.id)}
              onCollect={() => collect(collection.keep(p))}
              onEdit={(change) => {
                onChange((c) => changeBoxPicture(c, p.id, change));
                collect(collection.update({ ...p, ...change }));
              }}
              onRemove={() => remove(p)}
              onGoTo={onGoTo}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
