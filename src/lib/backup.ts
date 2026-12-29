import { useSyncExternalStore } from "react";
import { browserDb } from "./browser-db";
import { oldBackups, backupName } from "./backup-files";
import type { Campaign } from "./types";

// Folder access exists in Edge and Chrome on a computer, and is not in TypeScript's types yet.
type Access = { mode: "readwrite" };
type Folder = FileSystemDirectoryHandle & {
  queryPermission(a: Access): Promise<PermissionState>;
  requestPermission(a: Access): Promise<PermissionState>;
  keys(): AsyncIterable<string>;
};
type Picker = (options: Access & { id: string }) => Promise<Folder>;
const picker = () => (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;

const HANDLE = "backupFolder";
const RW: Access = { mode: "readwrite" };
const WAIT = 1500;

interface BackupState {
  /** paused: the browser wants the player's permission again. */
  status: "unsupported" | "off" | "on" | "paused";
  folder?: string;
  savedAt?: number;
  error?: string;
}

const START: BackupState = { status: "off" };
let state = START;
let folder: Folder | undefined;
let source: { list: () => Campaign[]; toFile: (c: Campaign) => string };
let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> = Promise.resolve();
const waiting = new Map<string, Campaign>();
const listeners = new Set<() => void>();

function set(patch: Partial<BackupState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

async function writeOne(to: Folder, c: Campaign) {
  const name = backupName(c);
  const file = await to.getFileHandle(name, { create: true });
  // The old file is only replaced once the new one is complete.
  const out = await file.createWritable();
  await out.write(source.toFile(c));
  await out.close();
  const names: string[] = [];
  for await (const n of to.keys()) names.push(n);
  for (const old of oldBackups(names, c.id)) await to.removeEntry(old);
}

function flush() {
  clearTimeout(timer);
  writing = writing.then(async () => {
    if (state.status !== "on" || !folder || waiting.size === 0) return;
    for (const [id, c] of [...waiting]) {
      try {
        await writeOne(folder, c);
        if (waiting.get(id) === c) waiting.delete(id);
        set({ savedAt: Date.now(), error: undefined });
      } catch (e) {
        console.error("backup failed (will retry with the next save):", e);
        if ((await folder.queryPermission(RW).catch(() => "denied")) !== "granted")
          set({ status: "paused" });
        else
          set({
            error: `The backup to "${folder.name}" failed. Check that the folder still exists, or choose another.`,
          });
        return;
      }
    }
  });
}

function backUpAll() {
  for (const c of source.list()) waiting.set(c.id, c);
  flush();
}

export const backup = {
  /** Pick up the folder chosen earlier. */
  async start(from: typeof source) {
    source = from;
    if (!picker()) return set({ status: "unsupported" });
    try {
      folder = (await browserDb.get("settings", HANDLE)) as Folder | undefined;
      if (!folder) return;
      const granted = (await folder.queryPermission(RW)) === "granted";
      set({ status: granted ? "on" : "paused", folder: folder.name });
      if (granted) backUpAll();
    } catch (e) {
      console.error("backup folder could not be opened:", e);
    }
  },

  async choose() {
    try {
      folder = await picker()!({ ...RW, id: "chronicle-backups" });
      set({ status: "on", folder: folder.name, error: undefined });
      backUpAll();
      await browserDb.put("settings", HANDLE, folder);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // closed without choosing
      console.error(e);
      set({
        error:
          e instanceof DOMException && e.name === "SecurityError"
            ? "Folders can't be chosen inside the Lovable preview. Open the app in its own tab."
            : "That folder could not be used. Try another one.",
      });
    }
  },

  /** Ask the browser for the folder again. Must follow a click. */
  async resume() {
    if (!folder) return;
    const answer = await folder.requestPermission(RW).catch(() => "denied");
    if (answer !== "granted") return;
    set({ status: "on", error: undefined });
    backUpAll();
  },

  async stop() {
    folder = undefined;
    waiting.clear();
    set({ status: "off", folder: undefined, savedAt: undefined, error: undefined });
    await browserDb.remove("settings", HANDLE).catch(() => {});
  },

  /** Back up a campaign shortly after it was saved. */
  schedule(c: Campaign) {
    if (state.status !== "on") return;
    waiting.set(c.id, c);
    clearTimeout(timer);
    timer = setTimeout(flush, WAIT);
  },
};

export function useBackup(): BackupState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => START,
  );
}
