import { useState } from "react";
import type { Campaign, Pace } from "@/lib/types";
import { PACE_OPTIONS } from "@/lib/types";
import { storage } from "@/lib/storage";

interface Props {
  campaign: Campaign;
  allCampaigns: Campaign[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onDelete: () => void;
  onUpdate: (c: Campaign) => void;
}

export function CampaignHeader({ campaign, allCampaigns, onSwitch, onNew, onDelete, onUpdate }: Props) {
  const [open, setOpen] = useState(false);
  const [paceOpen, setPaceOpen] = useState(false);

  const currentPace = PACE_OPTIONS.find((p) => p.id === campaign.setup.pace) ?? PACE_OPTIONS[1];

  const setPace = (pace: Pace) => {
    const next: Campaign = { ...campaign, setup: { ...campaign.setup, pace } };
    storage.save(next);
    onUpdate(next);
    setPaceOpen(false);
  };

  return (
    <header className="flex items-center justify-between border-b border-border bg-background/80 px-6 py-3 backdrop-blur">
      <div className="flex items-center gap-4">
        <div className="font-serif text-xs uppercase tracking-[0.4em] text-gold">Chronicle</div>
        <div className="h-4 w-px bg-border" />
        <div>
          <div className="font-serif text-lg leading-tight text-foreground">{campaign.title}</div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {campaign.setup.era} · {campaign.setup.setting || "—"}
          </div>
        </div>
      </div>
      <div className="relative flex items-center gap-2">
        <div className="relative">
          <button
            onClick={() => setPaceOpen((o) => !o)}
            className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-gold hover:text-gold"
            title="Adjust how fast your fortune scales"
          >
            Pace: <span className="text-gold">{currentPace.label}</span>
          </button>
          {paceOpen && (
            <div className="absolute right-0 top-full z-20 mt-2 w-80 rounded border border-border bg-popover p-2 shadow-gold">
              {PACE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPace(p.id)}
                  className={`block w-full rounded px-3 py-2 text-left transition-colors hover:bg-secondary ${
                    p.id === campaign.setup.pace ? "bg-secondary/60" : ""
                  }`}
                >
                  <div className={`font-serif text-sm ${p.id === campaign.setup.pace ? "text-gold" : "text-foreground"}`}>
                    {p.label}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{p.blurb}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-gold hover:text-gold"
        >
          Chronicles ({allCampaigns.length})
        </button>
        <button
          onClick={onNew}
          className="rounded border border-gold/50 bg-gold/10 px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-gold hover:bg-gold/20"
        >
          + New
        </button>
        <button
          onClick={() => {
            if (confirm(`Delete "${campaign.title}"? This cannot be undone.`)) onDelete();
          }}
          className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-destructive hover:text-destructive"
        >
          Delete
        </button>

        {open && (
          <div className="absolute right-0 top-full z-20 mt-2 w-80 rounded border border-border bg-popover p-2 shadow-gold">
            {allCampaigns.length === 0 && (
              <div className="p-3 text-sm text-muted-foreground">No other chronicles.</div>
            )}
            {allCampaigns.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  storage.setActive(c.id);
                  onSwitch(c.id);
                  setOpen(false);
                }}
                className={`block w-full rounded px-3 py-2 text-left transition-colors hover:bg-secondary ${
                  c.id === campaign.id ? "bg-secondary/60" : ""
                }`}
              >
                <div className="font-serif text-base text-foreground">{c.title}</div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  {c.setup.era} · {c.messages.length} turns
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
