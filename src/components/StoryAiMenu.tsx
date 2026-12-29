import { useEffect, useState } from "react";
import { hasOwnKey } from "@/lib/story-ai.functions";
import { chooseStoryAi, useStoryAi, type StoryAi } from "@/lib/story-choice";

const CHOICES: { id: StoryAi; label: string; blurb: string }[] = [
  {
    id: "google",
    label: "My own Google key",
    blurb: "No Lovable credits for the story. Google sets a limit per day.",
  },
  { id: "lovable", label: "Lovable", blurb: "Uses your Lovable credits." },
];

/** Chooses who writes the story: Google with the player's own key, or Lovable. */
export function StoryAiMenu() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const choice = useStoryAi();
  useEffect(() => {
    // Looked up again on opening, so a key that was just added is noticed.
    hasOwnKey().then(
      (r) => setReady(r.ready),
      () => {},
    );
  }, [open]);
  const used: StoryAi = ready === false ? "lovable" : choice;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-10 rounded border border-border px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        title="Who writes the story, and what it costs"
      >
        AI:{" "}
        <span className="text-gold">
          {ready === null ? "…" : used === "google" ? "Google" : "Lovable"}
        </span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded border border-border bg-popover p-3 text-sm text-foreground shadow-gold">
          {CHOICES.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="story-ai"
                className="mt-1"
                checked={used === c.id}
                disabled={c.id === "google" && !ready}
                onChange={() => chooseStoryAi(c.id)}
              />
              <span>
                {c.label}
                <span className="block text-[13px] text-muted-foreground">{c.blurb}</span>
              </span>
            </label>
          ))}
          <p className="text-[13px] text-muted-foreground">
            {ready === false
              ? "Your Google key isn't set up yet, so Lovable writes the story. Add it in Lovable as a secret named GEMINI_API_KEY."
              : "Pictures always use Lovable credits."}
          </p>
        </div>
      )}
    </div>
  );
}
