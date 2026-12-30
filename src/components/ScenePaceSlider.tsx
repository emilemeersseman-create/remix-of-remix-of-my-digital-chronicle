import { useEffect, useState } from "react";
import { SCENE_PACES, type ScenePace } from "@/lib/scene-pace";

interface Props {
  pace: ScenePace | undefined;
  onPace: (pace: ScenePace) => void;
}

/** How the next reply is told. It can be changed at any moment, also while a reply is being written. */
export function ScenePaceSlider({ pace = "normal", onPace }: Props) {
  const at = SCENE_PACES.findIndex((p) => p.id === pace);
  const now = SCENE_PACES[at];
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1">
      <div className="w-full max-w-md">
        {/* Inset by half a column, so that the knob stands above the words. */}
        <input
          type="range"
          min={0}
          max={SCENE_PACES.length - 1}
          step={1}
          value={at}
          onChange={(e) => onPace(SCENE_PACES[Number(e.target.value)].id)}
          aria-label="Scene pace"
          aria-valuetext={now.label}
          className="mx-[10.5%] block h-5 w-[79%] cursor-pointer accent-gold"
        />
        <div className="grid grid-cols-4">
          {SCENE_PACES.map((p) => (
            <button
              key={p.id}
              type="button"
              tabIndex={-1}
              onClick={() => onPace(p.id)}
              title={p.blurb}
              className={`min-h-7 px-0.5 text-center text-xs leading-tight hover:text-gold-soft ${
                p.id === now.id ? "text-gold-soft" : "text-muted-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {/* A phone has little room, so there it shows only where it changes how to type. */}
      <p
        className={`min-w-0 flex-1 basis-60 text-xs leading-snug text-muted-foreground ${pace === "talk" ? "" : "hidden sm:block"}`}
      >
        {now.blurb}
      </p>
    </div>
  );
}

const SHOWN = "chronicle.paceSlider.v1";

/** Whether the slider is in view. Hidden at first, and remembered in this browser for every campaign. */
export function usePaceShown(): [boolean, () => void] {
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(localStorage.getItem(SHOWN) === "yes"), []);
  const toggle = () => {
    setShown(!shown);
    try {
      localStorage.setItem(SHOWN, shown ? "no" : "yes");
    } catch {
      /* Only the choice for next time is lost. */
    }
  };
  return [shown, toggle];
}

/** Shows or hides the slider. It always names the pace, so a hidden one is never forgotten. */
export function PaceToggle({ pace = "normal", shown, onToggle }: { pace?: ScenePace; shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={shown}
      title={shown ? "Hide the pace slider" : "Change how the next replies are told"}
      className="min-h-8 rounded border border-border px-2.5 text-foreground hover:border-gold hover:text-gold-soft"
    >
      Scene pace: <span className="text-gold-soft">{SCENE_PACES.find((p) => p.id === pace)?.label}</span>{" "}
      <span aria-hidden="true">{shown ? "▾" : "▴"}</span>
    </button>
  );
}
