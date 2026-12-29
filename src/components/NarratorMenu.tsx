import { useState } from "react";
import { narrator, useNarrator } from "@/lib/narrator";
import { femaleVoices, isNatural, selectFemaleVoice, voiceLabel } from "@/lib/speech";

const SAMPLE =
  "Come closer. The night is young, and the city has so many secrets... Shall we begin?";
const SPEEDS = [
  { label: "Slow", rate: 0.85 },
  { label: "Relaxed", rate: 0.95 },
  { label: "Brisk", rate: 1.1 },
];

export function NarratorMenu() {
  const [open, setOpen] = useState(false);
  const auto = useNarrator((s) => s.auto);
  const rate = useNarrator((s) => s.rate);
  const preferred = useNarrator((s) => s.voice);
  const all = useNarrator((s) => s.voices);
  const error = useNarrator((s) => (s.error?.id === "sample" ? s.error.text : null));
  const voices = femaleVoices(all);
  const active = selectFemaleVoice(all, preferred);
  const sample = () => void narrator.play("sample", SAMPLE);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-gold hover:text-gold"
        title="Choose the narrator's voice"
      >
        Narrator: <span className="text-gold">{auto ? "Auto" : "Manual"}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded border border-border bg-popover p-3 shadow-gold">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                narrator.configure({ auto: e.target.checked });
                if (!e.target.checked) narrator.stop();
              }}
            />
            Read new messages automatically
          </label>

          <div className="mt-3 flex gap-2" role="group" aria-label="Reading speed">
            {SPEEDS.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={s.rate === rate}
                onClick={() => {
                  narrator.configure({ rate: s.rate });
                  sample();
                }}
                className={`flex-1 rounded border px-2 py-1 text-xs ${
                  s.rate === rate ? "border-gold text-gold" : "border-border text-muted-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-[40vh] overflow-y-auto" role="group" aria-label="Voice">
            {voices.map((v) => (
              <button
                key={v.name}
                type="button"
                aria-pressed={v === active}
                onClick={() => {
                  narrator.configure({ voice: v.name });
                  sample();
                }}
                className={`block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-secondary ${
                  v === active ? "bg-secondary/60 text-gold" : "text-foreground"
                }`}
              >
                {voiceLabel(v)}
              </button>
            ))}
          </div>
          {!voices.some(isNatural) && (
            <p className="mt-2 text-xs text-muted-foreground">
              This browser has no natural voices. Open the app in Microsoft Edge on your computer to
              get them.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
