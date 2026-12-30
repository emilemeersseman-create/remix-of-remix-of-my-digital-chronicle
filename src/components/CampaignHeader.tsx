import { useRef, useState } from "react";
import type { Campaign, Pace } from "@/lib/types";
import { PACE_OPTIONS } from "@/lib/types";
import { BackupMenu } from "@/components/BackupMenu";
import { FamilyLine } from "@/components/FamilyLine";
import { NarratorMenu } from "@/components/NarratorMenu";
import { SoundMenu } from "@/components/SoundMenu";
import { StoryAiMenu } from "@/components/StoryAiMenu";
import { album } from "@/lib/album";
import { asTree } from "@/lib/branches";
import { campaignFile, normalize, storage } from "@/lib/storage";

interface Props {
  campaign: Campaign;
  allCampaigns: Campaign[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onDelete: () => void;
  onUpdate: (c: Campaign) => void;
  /** Change something about the open campaign, starting from its newest saved version. */
  onChange: (change: (c: Campaign) => Campaign) => void;
  onLoaded: () => void;
  panel: Panel;
  onPanel: (panel: Panel) => void;
  /** Open the album, map and relationship web. */
  onBook: () => void;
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

export function CampaignHeader({ campaign, allCampaigns, onSwitch, onNew, onDelete, onUpdate, onChange, onLoaded, panel, onPanel, onBook }: Props) {
  const [open, setOpen] = useState(false);
  const [family, setFamily] = useState(false);
  const [paceOpen, setPaceOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentPace = PACE_OPTIONS.find((p) => p.id === campaign.setup.pace) ?? PACE_OPTIONS[1];

  const exportCampaign = async () => {
    const blob = new Blob([campaignFile(await album.pack(campaign))], {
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
      await album.unpack(parsed);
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
        portraits: parsed.portraits,
        narrator: parsed.narrator,
        voices: parsed.voices,
        places: parsed.places,
        paintings: Array.isArray(parsed.paintings) ? parsed.paintings : undefined,
        drawnPlaces: parsed.drawnPlaces,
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
    <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-2.5 sm:px-6">
      <div className="min-w-0">
        <div className="break-words font-serif text-2xl leading-tight text-foreground">{campaign.title}</div>
        {campaign.setup.era && <div className="truncate text-[13px] text-muted-foreground">{campaign.setup.era}</div>}
      </div>
      <div className="relative flex flex-wrap items-center gap-2">
        {(["ledger", "ask"] as const).map((p) => (
          <button
            key={p}
            onClick={() => onPanel(panel === p ? null : p)}
            aria-pressed={panel === p}
            title={p === "ledger" ? "See and correct what the AI remembers" : "Ask a question outside the story"}
            className={`rounded border min-h-10 px-3.5 text-[13px] hover:border-gold hover:text-gold ${
              panel === p ? "border-gold text-gold" : "border-border text-foreground"
            }`}
          >
            {p === "ledger" ? "Ledger" : "Ask"}
          </button>
        ))}
        <button
          onClick={onBook}
          title="Your painted scenes, your own pictures for the story, the places you have been, and who is bound to whom"
          className="min-h-10 rounded border border-border px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        >
          Pictures, map, people
        </button>
        <div className="relative">
          <button
            onClick={() => setPaceOpen((o) => !o)}
            className="rounded border border-border min-h-10 px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
            title="Adjust how fast your fortune scales"
          >
            Fortune: <span className="text-gold">{currentPace.label}</span>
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
          onClick={() => setFamily(true)}
          title="Everyone you have played in this chronicle"
          className="min-h-10 rounded border border-border px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        >
          Family line
        </button>
        {family && <FamilyLine campaign={campaign} onChange={onChange} onClose={() => setFamily(false)} />}
        <NarratorMenu />
        <SoundMenu />
        <StoryAiMenu />
        <BackupMenu onLoaded={onLoaded} />
        <button
          onClick={() => setOpen((o) => !o)}
          className="rounded border border-border min-h-10 px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
        >
          Chronicles ({allCampaigns.length})
        </button>
        <button
          onClick={onNew}
          className="rounded border border-gold/50 bg-gold/10 min-h-10 px-3.5 text-[13px] text-gold hover:bg-gold/20"
        >
          + New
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
                <div className="text-xs text-muted-foreground">
                  {c.setup.era && `${c.setup.era} · `}{c.messages.length} turns{c.branch && ` · split off after ${c.branch.at}`}
                </div>
              </button>
            ))}
            <div className="mt-2 border-t border-border pt-2">
              {(
                [
                  ["Save this chronicle to a file", () => void exportCampaign()],
                  ["Load a chronicle from a file…", () => fileInputRef.current?.click()],
                ] as const
              ).map(([label, act]) => (
                <button
                  key={label}
                  onClick={act}
                  className="block w-full rounded px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-secondary"
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => {
                  if (confirm(`Delete "${campaign.title}"? This cannot be undone.`)) onDelete();
                }}
                className="block w-full rounded px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
              >
                Delete this chronicle
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
