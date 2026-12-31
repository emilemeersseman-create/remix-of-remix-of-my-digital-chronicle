import { useSyncExternalStore } from "react";
import { albumDb, browserDb } from "./browser-db";
import { backupName, newestBackups, oldBackups, oldSetupBackups, setupBackupName, setupBackups } from "./backup-files";
import { ALL_MOODS } from "./feelings";
import {
  isNarratorFile,
  moodFileName,
  moodOfFile,
  narratorFile,
  narratorFileName,
  narratorFromFile,
  type PicturedFace,
} from "./narrator-file";
import { WORDS } from "./ready-made";
import { isEmpty, keptFromFile, missingFrom, startingPoints, type Kept } from "./starting-points";
import type { Campaign, FaceMood, MoodPicture } from "./types";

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
let source: {
  list: () => Campaign[];
  toFile: (c: Campaign) => string;
  /** Null for a file of the other app, or one that is no campaign. */
  fromFile: (text: string) => Campaign | null;
  restore: (c: Campaign) => void;
};
/** House rules and starting points still to be written. "ifAny" never writes an empty list over an earlier file. */
let setupWaiting: "no" | "ifAny" | "yes" = "no";
let timer: ReturnType<typeof setTimeout> | undefined;
let writing: Promise<void> = Promise.resolve();
const waiting = new Map<string, Campaign>();
const listeners = new Set<() => void>();

function set(patch: Partial<BackupState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

async function namesIn(from: Folder): Promise<string[]> {
  const names: string[] = [];
  for await (const n of from.keys()) names.push(n);
  return names;
}

const read = async (from: Folder, name: string) => (await (await from.getFileHandle(name)).getFile()).text();

async function writeFile(to: Folder, name: string, content: string | Blob) {
  const file = await to.getFileHandle(name, { create: true });
  // The old file is only replaced once the new one is complete.
  const out = await file.createWritable();
  await out.write(content);
  await out.close();
}

async function writeOne(to: Folder, c: Campaign) {
  await writeFile(to, backupName(c), source.toFile(c));
  for (const old of oldBackups(await namesIn(to), c.id)) await to.removeEntry(old);
  await writePictures(to, PAINTED, c.paintings);
  await writePictures(to, OWN, c.box);
}

/** Painted scenes and the player's own pictures get folders of their own. A picture never changes, so each is written once. */
const PAINTED = "painted pictures";
const OWN = "my pictures";

async function writePictures(to: Folder, name: string, pictures: { id: string; file: string }[] = []) {
  if (!pictures.length) return;
  const into = (await to.getDirectoryHandle(name, { create: true })) as Folder;
  const have = new Set(await namesIn(into));
  for (const { id, file } of pictures) {
    if (have.has(file)) continue;
    const picture = await albumDb.get("pictures", id);
    if (picture instanceof Blob) await writeFile(into, file, picture);
  }
}

async function writeSetup(to: Folder, evenEmpty: boolean) {
  const { points, rules, pictures } = await startingPoints.load();
  if (!evenEmpty && isEmpty({ points, rules, pictures })) return;
  await writeFile(to, setupBackupName(WORDS.one), JSON.stringify({ rules, points, pictures }, null, 2));
  await writePictures(to, OWN, pictures);
  for (const old of oldSetupBackups(await namesIn(to), WORDS.one)) await to.removeEntry(old);
}

/** The newest house rules and starting points in the folder. */
async function readSetup(from: Folder): Promise<Kept> {
  const [newest] = setupBackups(await namesIn(from), WORDS.one);
  return newest ? keptFromFile(await read(from, newest)) : { points: [], rules: [], pictures: [] };
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(flush, WAIT);
}

function flush() {
  clearTimeout(timer);
  writing = writing.then(async () => {
    if (state.status !== "on" || !folder || (waiting.size === 0 && setupWaiting === "no")) return;
    const jobs = [...waiting].map(([id, c]) => async (to: Folder) => {
      await writeOne(to, c);
      if (waiting.get(id) === c) waiting.delete(id);
    });
    if (setupWaiting !== "no")
      jobs.push(async (to) => {
        const now = setupWaiting;
        setupWaiting = "no";
        try {
          await writeSetup(to, now === "yes");
        } catch (e) {
          setupWaiting = now;
          throw e;
        }
      });
    for (const job of jobs) {
      if (!folder) return;
      try {
        await job(folder);
        set({ savedAt: Date.now(), error: undefined });
      } catch (e) {
        console.error("backup failed (will retry with the next save):", e);
        if (!folder) return;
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
  if (setupWaiting === "no") setupWaiting = "ifAny";
  flush();
}

/** What the folder holds that this browser does not. */
export interface Found {
  /** `here` tells whether an older version is in this browser, which loading replaces. */
  campaigns: { campaign: Campaign; here: boolean }[];
  kept: Kept;
  /** Files that could not be read. */
  broken: number;
}

/** A narrator's picture in the folder. */
export interface SavedNarrator {
  name: string;
  face: PicturedFace;
}

export const backup = {
  /** Pick up the folder chosen earlier. */
  async start(from: typeof source) {
    source = from;
    startingPoints.onChange(() => {
      if (state.status !== "on") return;
      setupWaiting = "yes";
      schedule();
    });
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

  /** Returns whether a folder is in use now. */
  async choose(): Promise<boolean> {
    set({ help: CHOOSING });
    let chosen: Folder;
    try {
      chosen = await picker()!({ ...RW, id: "chronicle-backups" });
    } catch (e) {
      console.error("no backup folder:", e);
      set({ help: whyNot(e) });
      return false;
    }
    folder = chosen;
    set({
      status: "on",
      folder: chosen.name,
      savedAt: undefined,
      error: undefined,
      help: undefined,
    });
    // Before anything is written: a browser that starts empty must not replace what an earlier one kept here.
    try {
      const added = await startingPoints.add(await readSetup(chosen));
      if (!isEmpty(added)) set({ help: "The house rules, starting points and pictures in this folder were added to this browser." });
    } catch (e) {
      console.error("house rules in the folder could not be read:", e);
    }
    backUpAll();
    try {
      await browserDb.put("settings", HANDLE, chosen);
    } catch (e) {
      console.error("backup folder could not be remembered:", e);
      set({
        help: "Backups work now, but the browser could not remember the folder. Choose it again next time you open the app.",
      });
    }
    return true;
  },

  /** Ask the browser for the folder again. Must follow a click. */
  async resume(): Promise<boolean> {
    if (!folder) return false;
    const answer = await folder.requestPermission(RW).catch(() => "denied");
    if (answer !== "granted") {
      set({ help: NOT_ALLOWED });
      return false;
    }
    set({ status: "on", error: undefined, help: undefined });
    backUpAll();
    return true;
  },

  /** Make sure there is a folder to use, asking the player where needed. Must follow a click. */
  async ready(): Promise<boolean> {
    if (state.status === "on") return true;
    if (state.status === "paused") return backup.resume();
    return state.status === "off" && backup.choose();
  },

  /** Save the narrator's picture. Both apps can load it, and it stays until the player deletes the file. */
  async saveNarrator(face: PicturedFace) {
    if (!folder) throw new Error("no backup folder");
    const jpeg = (f: PicturedFace) => new Blob([narratorFile(f)], { type: "image/jpeg" });
    await writeFile(folder, narratorFileName(face), jpeg(face));
    for (const mood of ALL_MOODS) {
      const picture = face.moods?.[mood];
      const name = moodFileName(face, mood);
      if (picture) await writeFile(folder, name, jpeg({ kind: picture.from === "painted" ? "painted" : "photo", image: picture.image, mouth: picture.mouth } as PicturedFace));
      // A mood that was removed must not come back with the next load.
      else await folder.removeEntry(name).catch(() => {});
    }
  },

  /** The narrators' pictures in the folder, newest first. */
  async narrators(): Promise<SavedNarrator[]> {
    if (!folder) throw new Error("no backup folder");
    const found: (SavedNarrator & { at: number })[] = [];
    const moods: { of: string; mood: FaceMood; picture: MoodPicture }[] = [];
    for (const name of (await namesIn(folder)).filter(isNarratorFile)) {
      try {
        const file = await (await folder.getFileHandle(name)).getFile();
        const face = narratorFromFile(new Uint8Array(await file.arrayBuffer()));
        const part = moodOfFile(name);
        if (face && part)
          moods.push({ ...part, picture: { image: face.image, from: face.kind === "painted" ? "painted" : "uploaded", mouth: face.mouth } });
        else if (face) found.push({ name, face, at: file.lastModified });
      } catch (e) {
        console.error(`${name} could not be read:`, e);
      }
    }
    for (const { of, mood, picture } of moods) {
      const face = found.find((f) => f.name === of)?.face;
      if (face) face.moods = { ...face.moods, [mood]: picture };
    }
    return found.sort((a, b) => b.at - a.at);
  },

  /** A painted scene or one of the player's own pictures from the folder, or null when it is not there. */
  async picture(file: string): Promise<Blob | null> {
    if (state.status !== "on" || !folder) return null;
    for (const name of [PAINTED, OWN]) {
      try {
        const from = await folder.getDirectoryHandle(name);
        return await (await from.getFileHandle(file)).getFile();
      } catch {
        // Not in this one.
      }
    }
    return null;
  },

  async stop() {
    folder = undefined;
    waiting.clear();
    setupWaiting = "no";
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
    schedule();
  },

  /** Look for campaigns, house rules and starting points in the folder that are missing or older here. */
  async find(): Promise<Found> {
    if (!folder) throw new Error("no backup folder");
    // Whatever is still to be written would look older than it is.
    flush();
    await writing;
    const from = folder;
    const here = new Map(source.list().map((c) => [c.id, c]));
    const found: Found = { campaigns: [], kept: { points: [], rules: [], pictures: [] }, broken: 0 };
    for (const name of newestBackups(await namesIn(from))) {
      try {
        const campaign = source.fromFile(await read(from, name));
        const mine = campaign && here.get(campaign.id);
        if (campaign && (!mine || campaign.updatedAt > mine.updatedAt)) found.campaigns.push({ campaign, here: !!mine });
      } catch (e) {
        console.error(`${name} could not be read:`, e);
        found.broken++;
      }
    }
    found.campaigns.sort((a, b) => b.campaign.updatedAt - a.campaign.updatedAt);
    try {
      found.kept = missingFrom(await startingPoints.load(), await readSetup(from));
    } catch (e) {
      console.error("house rules in the folder could not be read:", e);
      found.broken++;
    }
    return found;
  },

  /** Put what the player picked from the folder in this browser. */
  async load(campaigns: Campaign[], kept?: Kept) {
    for (const c of campaigns) source.restore(c);
    if (kept) await startingPoints.add(kept);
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
