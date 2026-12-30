import { useEffect, useRef } from "react";
import { ambience, useAmbience } from "@/lib/ambience";
import { entrancesIn, hasTheme, isCue, themeChoice, themeFor, withTheme } from "@/lib/entrances";
import { narratorState, onNarrator } from "@/lib/narrator";
import type { Campaign } from "@/lib/types";

/** Between two melodies, in milliseconds. */
const REST = 1500;

/** Plays someone's melody when they walk in: as their name is read, or at once when nobody reads. */
export function ThemeMusic({ campaign }: { campaign: Campaign }) {
  const { music } = useAmbience();
  const open = useRef(campaign);
  open.current = campaign;
  const latest = campaign.messages.filter((m) => m.role === "assistant").at(-1)?.id;
  /** The reply that was there when the campaign was opened. Nobody walks in then. */
  const old = useRef(latest);

  useEffect(() => {
    if (!music) return;
    let reading: string | null = null;
    /** Who still has to walk in during the reply that is read. */
    let coming: string[] = [];
    let free = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const play = (names: string[]) => {
      for (const name of names) {
        const theme = themeFor(open.current, name);
        const wait = Math.max(0, free - Date.now());
        free = Date.now() + wait + theme.seconds * 1000 + REST;
        if (wait === 0) void ambience.theme(theme);
        else timer = setTimeout(() => void ambience.theme(theme), wait);
      }
    };
    const listen = () => {
      const { speakingId, saying, speaker, error } = narratorState();
      if (speakingId !== reading) {
        reading = speakingId;
        coming = speakingId ? entrancesIn(open.current, speakingId) : [];
        if (!speakingId) clearTimeout(timer);
      }
      if (reading && saying) {
        const id = reading;
        const now = coming.filter((name) => isCue(open.current, name, id, { saying, speaker }));
        coming = coming.filter((name) => !now.includes(name));
        play(now);
      }
      // Nobody reads the newest reply aloud, because that is off or no voice works.
      if (latest && latest !== old.current && !speakingId) {
        const silent = !narratorState().auto || error?.id === latest;
        old.current = latest;
        // In full screen the reading starts a moment later, and then brings the melodies itself.
        if (silent)
          timer = setTimeout(() => {
            if (!narratorState().speakingId) play(entrancesIn(open.current, latest));
          }, 400);
      }
    };
    listen();
    const forget = onNarrator(listen);
    return () => {
      forget();
      clearTimeout(timer);
    };
  }, [music, latest]);

  useEffect(() => () => ambience.endTheme(), []);
  return null;
}

/** In someone's window: hear their melody, get another one, and choose when it plays. */
export function ThemeSettings({
  campaign,
  name,
  onChange,
}: {
  campaign: Campaign;
  name: string;
  onChange: (change: (c: Campaign) => Campaign) => void;
}) {
  const { music } = useAmbience();
  const { play, turn = 0 } = themeChoice(campaign, name);
  const link = "text-sm text-gold-soft underline-offset-4 hover:text-gold hover:underline";
  return (
    <div className="space-y-2">
      <label className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-foreground">
        Theme music
        <select
          value={play ?? ""}
          onChange={(e) => {
            const chosen = e.target.value as "" | "always" | "never";
            onChange((c) => withTheme(c, name, { play: chosen || undefined }));
          }}
          className="min-h-9 rounded border border-border bg-input px-2 text-sm text-foreground focus:border-gold focus:outline-none"
        >
          <option value="">{`Automatic (now ${hasTheme({ ...campaign, themes: undefined }, name) ? "on" : "off"})`}</option>
          <option value="always">When they walk in</option>
          <option value="never">Never</option>
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <button type="button" className={link} onClick={() => void ambience.theme(themeFor(campaign, name))}>
          Hear it
        </button>
        <button
          type="button"
          className={link}
          onClick={() => {
            const change = (c: Campaign) => withTheme(c, name, { turn: turn + 1 });
            onChange(change);
            void ambience.theme(themeFor(change(campaign), name));
          }}
        >
          Another melody
        </button>
        {!music && (
          <span className="text-[13px] text-muted-foreground">Theme music is off under Sound.</span>
        )}
      </div>
    </div>
  );
}
