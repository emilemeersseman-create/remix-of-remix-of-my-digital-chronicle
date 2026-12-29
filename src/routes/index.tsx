import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CampaignSetup } from "@/components/CampaignSetup";
import { ChatView } from "@/components/ChatView";
import { CampaignHeader } from "@/components/CampaignHeader";
import { LedgerPanel } from "@/components/LedgerPanel";
import { storage } from "@/lib/storage";
import type { Campaign } from "@/lib/types";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [all, setAll] = useState<Campaign[]>([]);
  const [creatingNew, setCreatingNew] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  useEffect(() => {
    const list = storage.list();
    setAll(list);
    const activeId = storage.activeId();
    const active = activeId ? list.find((c) => c.id === activeId) : list[0];
    if (active) {
      storage.setActive(active.id);
      setCampaign(active);
    }
    // Open by default only where it fits beside the story.
    setLedgerOpen(window.matchMedia("(min-width: 1024px)").matches);
    setHydrated(true);
  }, []);

  const refresh = () => setAll(storage.list());

  if (!hydrated) return <div className="min-h-screen bg-background" />;

  if (creatingNew || !campaign) {
    return (
      <CampaignSetup
        existingCampaigns={all}
        onStart={(c) => {
          storage.setActive(c.id);
          setCampaign(c);
          setCreatingNew(false);
          refresh();
        }}
      />
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <CampaignHeader
        campaign={campaign}
        allCampaigns={all}
        ledgerOpen={ledgerOpen}
        onToggleLedger={() => setLedgerOpen((o) => !o)}
        onUpdate={(c) => {
          setCampaign(c);
          refresh();
        }}
        onSwitch={(id) => {
          const c = storage.get(id);
          if (c) {
            storage.setActive(c.id);
            setCampaign(c);
          }
        }}
        onNew={() => setCreatingNew(true)}
        onDelete={() => {
          storage.remove(campaign.id);
          const rest = storage.list();
          setAll(rest);
          if (rest.length > 0) {
            storage.setActive(rest[0].id);
            setCampaign(rest[0]);
          } else {
            setCampaign(null);
            setCreatingNew(true);
          }
        }}
      />
      <div className="relative flex min-h-0 flex-1">
        <ChatView
          campaign={campaign}
          onUpdate={(c) => {
            setCampaign(c);
            refresh();
          }}
        />
        {ledgerOpen && (
          <div className="absolute inset-y-0 right-0 z-10 w-full max-w-sm bg-background lg:static lg:w-80 lg:shrink-0">
            <LedgerPanel campaign={campaign} />
          </div>
        )}
      </div>
    </div>
  );
}
