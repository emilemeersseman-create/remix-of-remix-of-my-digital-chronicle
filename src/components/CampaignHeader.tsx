import { useRef, useState } from "react";
import type { Campaign, Pace } from "@/lib/types";
import { PACE_OPTIONS } from "@/lib/types";
import { BackupMenu } from "@/components/BackupMenu";
import { NarratorMenu } from "@/components/NarratorMenu";
import { asTree } from "@/lib/branches";
import { campaignFile, normalize, storage } from "@/lib/storage";

interface Props {
  campaign: Campaign;
  allCampaigns: Campaign[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onDelete: () => void;
  onUpdate: (c: Campaign) => void;
  onLoaded: () => void;
  panel: Panel;
  onPanel: (panel: Panel) => void;
}

/** What is open beside the story. */
export type Panel = "ledger" | "ask" | null;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function safeFilename(title: string) {
  const base = title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `chronicle-${base || "campaign"}.json`;
}

export function CampaignHeader({ campaign, allCampaigns, onSwitch, onNew, onDelete, onUpdate, onLoaded, panel, onPanel }: Props) {
  const [open, setOpen] = useState(false);
  const [paceOpen, setPaceOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentPace = PACE_OPTIONS.find((p) => p.id === campaign.setup.pace) ?? PACE_OPTIONS[1];

  const exportCampaign = () => {
    const blob = new Blob([campaignFile(campaign)], {
      type: "application/json;charset=utf-8",
    });
    downloadBlob(blob, safeFilename(campaign.title));
  };

  const importCampaign = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<Campaign>;
      if (!parsed || typeof parsed !== "object" || !parsed.setup || !Array.isArray(parsed.messages)) {
        throw new Error("Not a campaign file");
      }
      const imported: Campaign = {
        id: typeof parsed.id === "string" && parsed.id ? parsed.id : crypto.randomUUID(),
        title: typeof parsed.title === "string" && parsed.title ? parsed.title : "Imported Chronicle",
        setup: parsed.setup as Campaign["setup"],
        createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
        updatedAt: Date.now(),
        messages: parsed.messages as Campaign["messages"],
        summary: typeof parsed.summary === "string" ? parsed.summary : "",
        summarizedThrough: typeof parsed.summarizedThrough === "number" ? parsed.summarizedThrough : -1,
        charactersThrough: typeof parsed.charactersThrough === "number" ? parsed.charactersThrough : undefined,
        world: (parsed.world ?? {}) as Campaign["world"],
        rulings: Array.isArray(parsed.rulings) ? parsed.rulings : undefined,
        corrections: Array.isArray(parsed.corrections) ? parsed.corrections : undefined,
        asides: Array.isArray(parsed.asides) ? parsed.asides : undefined,
        branch: parsed.branch,
        form: parsed.form,
        origin: parsed.origin,
      };
      if (allCampaigns.some((c) => c.id === imported.id)) imported.id = crypto.randomUUID();
      const saved = storage.save(normalize(imported));
      storage.setActive(saved.id);
      onUpdate(saved);
    } catch {
      alert("That file could not be loaded. Please pick a campaign file exported from Chronicle.");
    }
  };

  const setPace = (pace: Pace) => {
    const next = storage.update(campaign.id, (c) => ({ ...c, setup: { ...c.setup, pace } }));
    if (next) onUpdate(next);
    setPaceOpen(false);
  };

  return (
    <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/80 px-6 py-3 backdrop-blur">
      <div className="flex items-center gap-4">
        <div className="font-serif text-xs uppercase tracking-[0.4em] text-gold">Chronicle</div>
        <div className="h-4 w-px bg-border" />
        <div>
          <div className="font-serif text-lg leading-tight text-foreground">{campaign.title}</div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {[campaign.setup.era, campaign.setup.setting].filter(Boolean).join(" · ") || "—"}
          </div>
        </div>
      </div>
      <div className="relative flex flex-wrap items-center gap-2">
        {(["ledger", "ask"] as const).map((p) => (
          <button
            key={p}
            onClick={() => onPanel(panel === p ? null : p)}
            aria-pressed={panel === p}
            title={p === "ledger" ? "See and correct what the AI remembers" : "Ask a question outside the story"}
            className={`rounded border px-3 py-1.5 text-xs uppercase tracking-[0.2em] hover:border-gold hover:text-gold ${
              panel === p ? "border-gold text-gold" : "border-border text-muted-foreground"
            }`}
          >
            {p === "ledger" ? "Ledger" : "Ask"}
          </button>
        ))}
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
        <NarratorMenu />
        <BackupMenu onLoaded={onLoaded} />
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
          onClick={exportCampaign}
          title="Save this chronicle as a file on your computer"
          className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-gold hover:text-gold"
        >
          Download
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Load a chronicle file from your computer"
          className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-gold hover:text-gold"
        >
          Upload
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importCampaign(file);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => {
            if (confirm(`Delete "${campaign.title}"? This cannot be undone.`)) onDelete();
          }}
          className="rounded border border-border px-3 py-1.5 text-xs uppercase tracking-[0.2em] text-muted-foreground hover:border-destructive hover:text-destructive"
        >
          Delete
        </button>

        {open && (
          <div className="absolute right-0 top-full z-20 mt-2 max-h-[65vh] w-80 overflow-y-auto rounded border border-border bg-popover p-2 shadow-gold">
            {allCampaigns.length === 0 && (
              <div className="p-3 text-sm text-muted-foreground">No other chronicles.</div>
            )}
            {asTree(allCampaigns).map(({ campaign: c, depth }) => (
              <button
                key={c.id}
                style={{ paddingLeft: `${0.75 + depth}rem` }}
                onClick={() => {
                  storage.setActive(c.id);
                  onSwitch(c.id);
                  setOpen(false);
                }}
                className={`block w-full rounded px-3 py-2 text-left transition-colors hover:bg-secondary ${
                  c.id === campaign.id ? "bg-secondary/60" : ""
                }`}
              >
                <div className="font-serif text-base text-foreground">{depth > 0 && <span className="text-gold-soft">↳ </span>}{c.title}</div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  {c.setup.era && `${c.setup.era} · `}{c.messages.length} turns{c.branch && ` · split off after ${c.branch.at}`}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
