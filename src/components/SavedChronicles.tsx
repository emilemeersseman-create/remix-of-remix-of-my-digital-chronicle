import type { Campaign } from "@/lib/types";

/** The chronicles saved in this browser, to go on with one instead of starting anew. */
export function SavedChronicles({ campaigns, onOpen }: { campaigns: Campaign[]; onOpen: (c: Campaign) => void }) {
  return (
    <div className="mb-8 rounded border border-gold/40 bg-card/70 p-4 shadow-gold sm:mb-10 sm:p-5">
      <p className="mb-3 text-xs uppercase tracking-[0.3em] text-gold">Resume a saved chronicle</p>
      {campaigns.length > 0 ? (
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {campaigns.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpen(c)}
              className="block w-full rounded border border-border bg-background/50 px-4 py-3 text-left transition-all hover:border-gold hover:bg-secondary/50"
            >
              <div className="font-serif text-base text-foreground sm:text-lg">{c.title}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                {[c.setup.era, `${c.messages.length} turns`, new Date(c.updatedAt).toLocaleDateString()].filter(Boolean).join(" · ")}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded border border-border bg-background/50 px-4 py-3 font-serif text-sm leading-relaxed text-muted-foreground">
          No saved chronicles were found in this browser.
        </div>
      )}
    </div>
  );
}
