import { useEffect, useState } from "react";
import { LocalAiSetup } from "@/components/LocalAiSetup";
import { switchNotice, useReadyNotice } from "@/lib/ready-notice";
import { ownKeys } from "@/lib/story-ai.functions";
import { chooseStoryAi, useStoryAi, type StoryAi } from "@/lib/story-choice";

const NAMES: Record<StoryAi, string> = {
  google: "Google",
  openrouter: "OpenRouter",
  local: "This computer",
  lovable: "Lovable",
};

const CHOICES: { id: StoryAi; label: string; blurb: string }[] = [
  {
    id: "google",
    label: "My own Google key",
    blurb: "No Lovable credits for the story. Google sets a limit per day.",
  },
  {
    id: "openrouter",
    label: "Free models (OpenRouter)",
    blurb: "Free, up to 50 requests per day. Can be slow or busy.",
  },
  {
    id: "local",
    label: "A model on this computer",
    blurb:
      "Free, without a limit. It only writes the story: your Google key or OpenRouter keeps the record.",
  },
  { id: "lovable", label: "Lovable", blurb: "Uses your Lovable credits." },
];

/** Chooses who writes the story: Google or OpenRouter with the player's own key, a model on this computer, or Lovable. */
export function StoryAiMenu() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<{ google: boolean; openrouter: boolean } | null>(null);
  const choice = useStoryAi();
  const notice = useReadyNotice();
  useEffect(() => {
    // Looked up again on opening, so a key that was just added is noticed.
    ownKeys().then(setReady, () => {});
  }, [open]);
  const used: StoryAi = choice === "google" && ready?.google === false ? "lovable" : choice;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-10 rounded border border-border px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        title="Who writes the story, and what it costs"
      >
        AI: <span className="text-gold">{ready === null ? "…" : NAMES[used]}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 max-h-[75vh] w-72 max-w-[calc(100vw-2rem)] space-y-3 overflow-y-auto rounded border border-border bg-popover p-3 text-sm text-foreground shadow-gold">
          {CHOICES.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="story-ai"
                className="mt-1"
                checked={used === c.id}
                disabled={(c.id === "google" || c.id === "openrouter") && !ready?.[c.id]}
                onChange={() => chooseStoryAi(c.id)}
              />
              <span>
                {c.label}
                <span className="block text-[13px] text-muted-foreground">{c.blurb}</span>
              </span>
            </label>
          ))}
          {choice === "local" && <LocalAiSetup />}
          {ready && !ready.google && (
            <p className="text-[13px] text-muted-foreground">
              To use your Google key, add it in Lovable as a secret named GEMINI_API_KEY.
            </p>
          )}
          {ready && !ready.openrouter && (
            <p className="text-[13px] text-muted-foreground">
              To use OpenRouter, add your key in Lovable as a secret named OPENROUTER_API_KEY.
            </p>
          )}
          <p className="text-[13px] text-muted-foreground">Pictures always use Lovable credits.</p>
          <label className="flex cursor-pointer items-start gap-2 border-t border-border pt-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={notice === "on"}
              disabled={notice === "blocked"}
              onChange={(e) => void switchNotice(e.target.checked)}
            />
            <span>
              Tell me when an answer is ready
              <span className="block text-[13px] text-muted-foreground">
                {notice === "blocked"
                  ? "Your browser blocks notifications here. Open the app in its own tab, or allow them in the site settings next to the address."
                  : "A silent notification, only while this tab is out of sight."}
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
