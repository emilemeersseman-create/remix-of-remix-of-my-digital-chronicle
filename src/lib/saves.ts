import { album, keptPictures } from "./album";
import { backup } from "./backup";
import { browserDb } from "./browser-db";
import { collection } from "./picture-collection";
import type { Campaign } from "./types";

const ACTIVE = "chronicle.activeId.v1";
const MOVED = "movedFromLocalStorage";

/** How this app read and wrote campaigns before they moved to IndexedDB. */
export interface OldSaves {
  read: () => Campaign[];
  /** Used only when this browser has no working IndexedDB. */
  write: (list: Campaign[]) => void;
  /** Extra copies that can go once everything has safely moved. */
  spareKeys: string[];
}

type Listener = () => void;

/**
 * All campaigns are held in memory, so the app can read them at once. Every
 * change is written to the browser's database, and to the backup folder.
 */
export function createSaves(
  old: OldSaves,
  normalize: (c: Campaign) => Campaign,
  toFile: (c: Campaign) => string,
  fromFile: (text: string) => Campaign | null,
) {
  let loaded: Promise<void> | undefined;
  let cache: Campaign[] = [];
  let useOld = false;
  let error: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  const listeners = new Set<Listener>();
  const emit = () => listeners.forEach((l) => l());

  function write(act: () => Promise<unknown>) {
    queue = queue.then(async () => {
      try {
        if (useOld) old.write(cache);
        else await act();
        error = null;
      } catch (e) {
        console.error("saving failed:", e);
        const full = e instanceof DOMException && e.name === "QuotaExceededError";
        error = `${full ? "Browser storage is full" : "This browser could not save"}, so your latest turns are NOT saved. Download this chronicle to a file before you close the page.`;
      }
      emit();
    });
  }

  async function moveOldSaves() {
    if (await browserDb.get("settings", MOVED)) return;
    const moved = old.read();
    const have = new Set((await browserDb.all("campaigns")).map((c) => (c as Campaign).id));
    for (const c of moved) if (!have.has(c.id)) await browserDb.put("campaigns", c.id, c);
    const saved = new Set((await browserDb.all("campaigns")).map((c) => (c as Campaign).id));
    if (!moved.every((c) => saved.has(c.id))) throw new Error("not every campaign was moved");
    await browserDb.put("settings", MOVED, true);
    // The main copy stays behind as it was, as a last resort. Only the duplicates go.
    for (const key of old.spareKeys) localStorage.removeItem(key);
  }

  async function load() {
    try {
      await moveOldSaves();
      cache = ((await browserDb.all("campaigns")) as Campaign[]).map(normalize);
      // Ask the browser not to clear these saves when the disk runs low.
      void navigator.storage?.persist?.().catch(() => {});
    } catch (e) {
      console.error("IndexedDB is not usable, falling back to localStorage:", e);
      useOld = true;
      cache = old.read();
    }
    await collection.start(cache).catch((e) => console.error("the picture collection could not be read:", e));
    void backup.start({ list: saves.list, toFile, fromFile, restore: saves.restore });
  }

  const saves = {
    /** Read everything in, once. Nothing else works before this is done. */
    load: (): Promise<void> => (loaded ??= load()),
    subscribe(l: Listener) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    lastError: () => error,
    list: (): Campaign[] => [...cache].sort((a, b) => b.updatedAt - a.updatedAt),
    get: (id: string): Campaign | undefined => cache.find((c) => c.id === id),
    save(c: Campaign): Campaign {
      const saved = { ...c, updatedAt: Date.now() };
      cache = [...cache.filter((x) => x.id !== c.id), saved];
      write(() => browserDb.put("campaigns", saved.id, saved));
      backup.schedule(saved);
      return saved;
    },
    /** Bring a campaign back from a backup, as it was then. */
    restore(c: Campaign) {
      cache = [...cache.filter((x) => x.id !== c.id), c];
      write(() => browserDb.put("campaigns", c.id, c));
    },
    /** Change the campaign as it is now. Does nothing if it was deleted in the meantime. */
    update(id: string, change: (c: Campaign) => Campaign): Campaign | undefined {
      const now = saves.get(id);
      return now && saves.save(change(now));
    },
    /**
     * Save what a turn changed. A turn takes a while, so whatever the player
     * changed meanwhile, such as the pace or a new ruling, is kept.
     */
    saveTurn(turn: Campaign): Campaign {
      return (
        saves.update(turn.id, (now) => ({
          ...now,
          messages: turn.messages,
          summary: turn.summary,
          summarizedThrough: turn.summarizedThrough,
          charactersThrough: turn.charactersThrough,
          checkpoints: turn.checkpoints,
          world: turn.world,
          setup: { ...turn.setup, pace: now.setup.pace },
        })) ?? turn
      );
    },
    remove(id: string) {
      const deleted = saves.get(id);
      const gone = deleted ? keptPictures(deleted) : [];
      cache = cache.filter((c) => c.id !== id);
      void album.forget(gone, cache);
      write(() => browserDb.remove("campaigns", id));
      if (saves.activeId() === id) saves.setActive(null);
    },
    activeId(): string | null {
      return typeof window === "undefined" ? null : localStorage.getItem(ACTIVE);
    },
    setActive(id: string | null) {
      try {
        if (id) localStorage.setItem(ACTIVE, id);
        else localStorage.removeItem(ACTIVE);
      } catch {
        /* Only which campaign opens first is lost. */
      }
    },
  };
  return saves;
}
