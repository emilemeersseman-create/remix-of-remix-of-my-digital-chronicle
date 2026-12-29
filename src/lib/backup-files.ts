import type { Campaign } from "./types";

/** Days with changes kept per campaign. */
const KEEP_DAYS = 7;

const key = (id: string) =>
  id
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toLowerCase();

/** One file per campaign per day it changed, such as "medici-1f2e3d4c.2026-12-29.chronicle.json". */
export function backupName(c: Pick<Campaign, "id" | "title" | "updatedAt">): string {
  const title = c.title
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);
  const d = new Date(c.updatedAt);
  const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
  return `${title || "chronicle"}-${key(c.id)}.${day}.chronicle.json`;
}

/** Files of this campaign beyond the newest days. Never names a file the app did not write. */
export function oldBackups(names: string[], id: string): string[] {
  const own = new RegExp(`-${key(id)}\\.(\\d{4}-\\d{2}-\\d{2})\\.chronicle\\.json$`);
  return names
    .flatMap((name) => {
      const day = own.exec(name)?.[1];
      return day ? [{ name, day }] : [];
    })
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(KEEP_DAYS)
    .map((f) => f.name);
}

/** The newest file of every campaign in the folder. */
export function newestBackups(names: string[]): string[] {
  const newest = new Map<string, { name: string; day: string }>();
  for (const name of names) {
    const [, id, day] = /-([a-z0-9]{8})\.(\d{4}-\d{2}-\d{2})\.chronicle\.json$/.exec(name) ?? [];
    if (id && day > (newest.get(id)?.day ?? "")) newest.set(id, { name, day });
  }
  return [...newest.values()].map((f) => f.name);
}

/** The file for house rules and starting points. It names the app, because both apps may share a folder. */
export function setupBackupName(app: string, now = new Date()): string {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return `${app}-house-rules-and-starting-points.${day}.json`;
}

/** Those files of this app, newest first. */
export function setupBackups(names: string[], app: string): string[] {
  const own = new RegExp(`^${app}-house-rules-and-starting-points\\.\\d{4}-\\d{2}-\\d{2}\\.json$`);
  return names.filter((n) => own.test(n)).sort().reverse();
}

export const oldSetupBackups = (names: string[], app: string): string[] => setupBackups(names, app).slice(KEEP_DAYS);
