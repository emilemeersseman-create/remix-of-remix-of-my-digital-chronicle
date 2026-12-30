import { useEffect, useMemo, useState } from "react";
import { ambience, useAmbience } from "@/lib/ambience";
import type { Scene } from "@/lib/scene";
import { soundscapeOf } from "@/lib/soundscape";

/** Plays the soft sounds of the place the story is in, for as long as it is on screen. */
export function SoundOfPlace({ scene }: { scene: Scene }) {
  const { where, place, light, weather, modern, intimate } = scene;
  const sounds = useMemo(
    () => soundscapeOf({ where, place, light, weather, modern, intimate }),
    [where, place, light, weather, modern, intimate],
  );
  useEffect(() => ambience.follow(sounds), [sounds]);
  useEffect(() => () => ambience.follow({}), []);
  return null;
}

/** Switches the background sound on and off, and sets how loud it is. */
export function SoundMenu() {
  const [open, setOpen] = useState(false);
  const { on, volume, music, musicVolume, waiting } = useAmbience();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-10 rounded border border-border px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        title="Sounds of the place and the weather, and theme music"
      >
        Sound: <span className="text-gold">{on ? "On" : "Off"}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded border border-border bg-popover p-3 text-sm text-foreground shadow-gold">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={on}
              onChange={(e) => ambience.configure({ on: e.target.checked })}
            />
            Soft sounds of the place and the weather
          </label>
          <label className="flex items-center gap-3">
            <span className="shrink-0">Volume</span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.01}
              value={volume}
              disabled={!on}
              onChange={(e) => ambience.configure({ volume: Number(e.target.value) })}
              className="min-w-0 flex-1 accent-[var(--gold)]"
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 border-t border-border pt-3">
            <input
              type="checkbox"
              checked={music}
              onChange={(e) => ambience.configure({ music: e.target.checked })}
            />
            Theme music when someone important walks in
          </label>
          <label className="flex items-center gap-3">
            <span className="shrink-0">Volume</span>
            <input
              type="range"
              aria-label="Volume of the theme music"
              min={0.05}
              max={1}
              step={0.01}
              value={musicVolume}
              disabled={!music}
              onChange={(e) => ambience.configure({ musicVolume: Number(e.target.value) })}
              className="min-w-0 flex-1 accent-[var(--gold)]"
            />
          </label>
          <p className="text-[13px] text-muted-foreground">
            {(on || music) && waiting
              ? "Your browser starts the sound after your first click on the page."
              : "Both get quieter while someone reads, and cost no credits. Press someone's face to hear or change their melody."}
          </p>
        </div>
      )}
    </div>
  );
}
