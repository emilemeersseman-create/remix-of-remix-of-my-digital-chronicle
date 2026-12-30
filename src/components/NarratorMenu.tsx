import { useState } from "react";
import { narrator, useNarrator } from "@/lib/narrator";
import { isOwn } from "@/lib/own-voices";
import { femaleVoices, isNatural, selectFemaleVoice, voiceLabel } from "@/lib/speech";

const LANGUAGES = [
  {
    language: "en",
    setting: "voice",
    label: "English stories",
    sample:
      "Come closer. The night is young, and the city has so many secrets... Shall we begin?",
  },
  {
    language: "nl",
    setting: "voiceNl",
    label: "Dutch stories",
    sample:
      "Kom dichterbij. De nacht is nog jong, en de stad zit vol geheimen... Zullen we beginnen?",
  },
] as const;
const SPEEDS = [
  { label: "Slow", rate: 0.85 },
  { label: "Relaxed", rate: 0.95 },
  { label: "Brisk", rate: 1.1 },
];

export function NarratorMenu() {
  const [open, setOpen] = useState(false);
  const auto = useNarrator((s) => s.auto);
  const cast = useNarrator((s) => s.cast);
  const acted = useNarrator((s) => s.acted);
  const rate = useNarrator((s) => s.rate);
  const own = useNarrator((s) => s.ownVoices);
  const ownStatus = useNarrator((s) => s.ownStatus);
  const voice = useNarrator((s) => s.voice);
  const voiceNl = useNarrator((s) => s.voiceNl);
  const chosen = { voice, voiceNl };
  const all = useNarrator((s) => s.voices);
  const error = useNarrator((s) => (s.error?.id === "sample" ? s.error.text : null));
  const reader = useNarrator((s) => s.reader);
  // A character who narrates may have a voice that goes before the one chosen here.
  const theirOwn = reader.gender === "man" || all.some((v) => v.name === reader.voice);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="rounded border border-border min-h-10 px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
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
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1"
              checked={cast}
              onChange={(e) => {
                narrator.stop();
                narrator.configure({ cast: e.target.checked });
              }}
            />
            Characters speak their own lines. Press a face to change that person's voice.
          </label>
          <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1"
              checked={acted}
              onChange={(e) => {
                narrator.stop();
                narrator.configure({ acted: e.target.checked });
              }}
            />
            Voices follow the story: whisper, shout, sad, happy
          </label>

          <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1"
              checked={own}
              onChange={(e) => void narrator.useOwn(e.target.checked)}
            />
            Use my own voices from this computer
          </label>
          {own && ownStatus !== "ready" && (
            <p role="status" className="mt-1 pl-6 text-xs text-muted-foreground">
              {ownStatus === "searching"
                ? "Looking for your voices. If the browser asks to reach this device, choose Allow."
                : "Not found, so another voice reads. Start your voices on this computer, open the app in its own tab, and tick this again."}
            </p>
          )}

          <div className="mt-3 flex gap-2" role="group" aria-label="Reading speed">
            {SPEEDS.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={s.rate === rate}
                onClick={() => {
                  narrator.configure({ rate: s.rate });
                  void narrator.play("sample", LANGUAGES[0].sample);
                }}
                className={`flex-1 rounded border px-2 py-1 text-xs ${
                  s.rate === rate ? "border-gold text-gold" : "border-border text-muted-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {theirOwn && (
            <p className="mt-3 text-xs text-muted-foreground">
              A character reads this story in a voice of their own. To change it, press Change
              narrator below the picture, or their face under In this scene.
            </p>
          )}

          <div className="mt-3 max-h-[40vh] overflow-y-auto" role="group" aria-label="Voice">
            {LANGUAGES.map(({ language, setting, label, sample: text }) => {
              const found = femaleVoices(all, language);
              const voices = [...found.filter(isOwn), ...found.filter((v) => !isOwn(v))];
              const active = selectFemaleVoice(all, chosen[setting], language);
              return (
                <div key={language} role="group" aria-label={label} className="mb-3 last:mb-0">
                  <p className="mb-1 px-2 text-xs text-muted-foreground">{label}</p>
                  {voices.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      aria-pressed={v === active}
                      onClick={() => {
                        narrator.configure({ [setting]: v.name });
                        narrator.sample(v, text);
                      }}
                      className={`block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-secondary ${
                        v === active ? "bg-secondary/60 text-gold" : "text-foreground"
                      }`}
                    >
                      {voiceLabel(v)}
                    </button>
                  ))}
                  {voices.length === 0 && (
                    <p className="px-2 text-xs text-muted-foreground">No voice found in this browser.</p>
                  )}
                </div>
              );
            })}
          </div>
          {!femaleVoices(all).some(isNatural) && (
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
