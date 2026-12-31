import { useSyncExternalStore } from "react";
import { browserDb } from "./browser-db";
import type { BoxPicture, Campaign } from "./types";

const KEY = "pictureCollection";

/** The pictures in what was saved, without anything malformed or double. */
export function readPictures(raw: unknown): BoxPicture[] {
  const good = (Array.isArray(raw) ? raw : []).filter(
    (p) => p && typeof p.id === "string" && typeof p.file === "string" && typeof p.note === "string",
  );
  return [
    ...new Map(
      good.map((p) => [p.id, { id: p.id, note: p.note, file: p.file, ...(p.again === true && { again: true }) }] as const),
    ).values(),
  ];
}

/** Add a picture, or bring its note up to date. An empty note never replaces one that says something. */
export function withPicture(list: BoxPicture[], p: BoxPicture): BoxPicture[] {
  const old = list.find((x) => x.id === p.id);
  const [next] = readPictures([{ ...p, note: p.note.trim() ? p.note : (old?.note ?? "") }]);
  return old ? list.map((x) => (x === old ? next : x)) : [...list, next];
}

/** The pictures of every campaign, oldest campaign first, so the newest note on a shared one wins. */
export const fromCampaigns = (campaigns: Pick<Campaign, "box" | "updatedAt">[]): BoxPicture[] =>
  [...campaigns]
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .flatMap((c) => c.box ?? [])
    .reduce(withPicture, []);

let list: BoxPicture[] = [];
const NOTHING: BoxPicture[] = [];
const listeners = new Set<() => void>();
let changed: (() => void) | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** One at a time, and always on what is saved now, because the app may be open twice. */
function inTurn<T>(act: () => Promise<T>): Promise<T> {
  const done = queue.then(act);
  queue = done.catch(() => {});
  return done;
}

function show(now: BoxPicture[]) {
  list = now;
  for (const l of listeners) l();
}

const change = (how: (now: BoxPicture[]) => BoxPicture[]) =>
  inTurn(async () => {
    const now = readPictures(await browserDb.get("settings", KEY));
    const next = how(now);
    if (next === now) return;
    await browserDb.put("settings", KEY, next);
    show(next);
    changed?.();
  });

/**
 * The player's own pictures with their notes, for use in any campaign. A campaign
 * has a copy of the note, and shares the picture itself, which `album.ts` keeps.
 */
export const collection = {
  /** Read it in. The first time it is filled with the pictures the campaigns already have. */
  start: (campaigns: Campaign[]): Promise<void> =>
    inTurn(async () => {
      const saved = await browserDb.get("settings", KEY);
      if (saved !== undefined) return show(readPictures(saved));
      const first = fromCampaigns(campaigns);
      await browserDb.put("settings", KEY, first);
      show(first);
    }),
  all: () => inTurn(async () => readPictures(await browserDb.get("settings", KEY))),
  keep: (p: BoxPicture) => change((now) => withPicture(now, p)),
  /** A changed note or setting. Nothing happens when the player took the picture out. */
  update: (p: BoxPicture) => change((now) => (now.some((x) => x.id === p.id) ? withPicture(now, p) : now)),
  /** Add those that are not here yet, from a backup. */
  add: (pictures: BoxPicture[]) =>
    change((now) => {
      const extra = pictures.filter((p) => !now.some((x) => x.id === p.id));
      return extra.length ? [...now, ...extra] : now;
    }),
  remove: (id: string) => change((now) => now.filter((p) => p.id !== id)),
  onChange(listener: () => void) {
    changed = listener;
  },
};

export const useCollection = (): BoxPicture[] =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => list,
    () => NOTHING,
  );
