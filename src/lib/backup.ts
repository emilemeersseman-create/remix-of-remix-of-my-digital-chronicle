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
  /** paused: the browser wants the player's permission again. framed: inside another page, where folders can't be chosen. */
  status: "unsupported" | "framed" | "off" | "on" | "paused";
  folder?: string;
  savedAt?: number;
  /** A backup went wrong. */
  error?: string;
  /** What to do while choosing or allowing a folder, or why that did not work. */
  help?: string;
}

const CHOOSING =
  "Pick a folder in the window that opened, then allow this site to save changes when the browser asks.";
const NOT_CHOSEN =
  "No folder was set. The browser refuses main folders such as Documents, Desktop, Downloads or a whole drive, so make a new folder inside Documents, for example Chronicle backups, and pick that one. Then allow this site to save changes when the browser asks. If it never asks, click the icon to the left of the web address and allow file editing for this site.";
const NOT_ALLOWED =
  "The browser did not give permission for the folder. Try again and allow it. If it never asks, click the icon to the left of the web address and allow file editing for this site.";

/** Why the folder window failed, and what to do. */
function whyNot(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  // The browser gives this same answer for closing the window, a protected folder and a refused permission.
  if (name === "AbortError") return NOT_CHOSEN;
  if (name === "NotAllowedError")
    return "A folder window is already open. It may be behind this one. Finish or close it first.";
  if (name === "SecurityError")
    return "The browser blocked the folder window. Open the app in its own tab, and click the button again.";
  return `That folder could not be used (${e instanceof Error ? e.message : String(e)}). Try another one.`;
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
    if (window.self !== window.top) return set({ status: "framed" });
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
    set({ help: CHOOSING });
    let chosen: Folder;
    try {
      chosen = await picker()!({ ...RW, id: "chronicle-backups" });
    } catch (e) {
      console.error("no backup folder:", e);
      return set({ help: whyNot(e) });
    }
    folder = chosen;
    set({
      status: "on",
      folder: chosen.name,
      savedAt: undefined,
      error: undefined,
      help: undefined,
    });
    backUpAll();
    try {
      await browserDb.put("settings", HANDLE, chosen);
    } catch (e) {
      console.error("backup folder could not be remembered:", e);
      set({
        help: "Backups work now, but the browser could not remember the folder. Choose it again next time you open the app.",
      });
    }
  },

  /** Ask the browser for the folder again. Must follow a click. */
  async resume() {
    if (!folder) return;
    const answer = await folder.requestPermission(RW).catch(() => "denied");
    if (answer !== "granted") return set({ help: NOT_ALLOWED });
    set({ status: "on", error: undefined, help: undefined });
    backUpAll();
  },

  async stop() {
    folder = undefined;
    waiting.clear();
    set({
      status: "off",
      folder: undefined,
      savedAt: undefined,
      error: undefined,
      help: undefined,
    });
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
