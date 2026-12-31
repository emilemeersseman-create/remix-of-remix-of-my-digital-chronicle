import { useSyncExternalStore } from "react";

/** Tells the player that an answer is there while the tab is out of sight: always with a mark
 * in the tab's title, and with a silent message from the browser when the player switched that on. */
const SAVED = "ready-notice";
const MARK = "● ";

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
let wanted: boolean | undefined;
let shown: Notification | undefined;

/** "blocked": the browser does not let this page show messages. */
export type ReadyNotice = "on" | "off" | "blocked";

function noticeNow(): ReadyNotice {
  if (typeof window === "undefined") return "off";
  if (!("Notification" in window) || Notification.permission === "denied") return "blocked";
  try {
    wanted ??= localStorage.getItem(SAVED) === "on";
  } catch {
    wanted ??= false;
  }
  return wanted && Notification.permission === "granted" ? "on" : "off";
}

/** Call this from a click: the browser may ask the player for permission. */
export async function switchNotice(on: boolean) {
  if (on && "Notification" in window && Notification.permission === "default")
    await Notification.requestPermission();
  wanted = on;
  try {
    localStorage.setItem(SAVED, on ? "on" : "off");
  } catch {
    // Not saved, but it holds until the page is reloaded.
  }
  changed();
}

export function useReadyNotice(): ReadyNotice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    noticeNow,
    () => "off",
  );
}

function clear() {
  if (document.hidden) return;
  document.removeEventListener("visibilitychange", clear);
  if (document.title.startsWith(MARK)) document.title = document.title.slice(MARK.length);
  shown?.close();
  shown = undefined;
}

/** Does nothing while the tab can be seen. The message never holds any of the story,
 * because others may be looking at the screen. */
export function noticeReady(campaign: string, failed = false) {
  if (typeof document === "undefined" || !document.hidden) return;
  if (!document.title.startsWith(MARK)) document.title = MARK + document.title;
  document.addEventListener("visibilitychange", clear);
  if (noticeNow() !== "on") return;
  try {
    shown?.close();
    const message = new Notification(failed ? "No answer this time" : "Your answer is ready", {
      body: campaign,
      silent: true,
    });
    message.onclick = () => {
      window.focus();
      message.close();
    };
    shown = message;
  } catch {
    // Some phones refuse this. The mark in the title is still there.
  }
}
