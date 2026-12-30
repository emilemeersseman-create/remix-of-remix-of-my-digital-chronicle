import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CampaignSetup } from "@/components/CampaignSetup";
import { SavedChronicles } from "@/components/SavedChronicles";
import { ChatView } from "@/components/ChatView";
import { CampaignHeader, type Panel } from "@/components/CampaignHeader";
import { LedgerPanel } from "@/components/LedgerPanel";
import { AskPanel } from "@/components/AskPanel";
import { NarratorFigure } from "@/components/NarratorFigure";
import { SaveNotice } from "@/components/SaveNotice";
import { SceneBanner } from "@/components/SceneBanner";
import { WorldBook } from "@/components/WorldBook";
import { StatusList } from "@/components/StatusList";
import { useWide } from "@/hooks/use-wide";
import { storage } from "@/lib/storage";
import { actionUsing } from "@/lib/dealings";
import type { Campaign } from "@/lib/types";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [all, setAll] = useState<Campaign[]>([]);
  const [creatingNew, setCreatingNew] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const wide = useWide();
  const [panel, setPanel] = useState<Panel>(null);
  const [book, setBook] = useState(false);
  /** The story fills the screen, as a film. */
  const [film, setFilm] = useState(false);
  /** Words the panel puts in the player's text box. */
  const [offered, setOffered] = useState<string | null>(null);
  /** Campaigns the Chronicler is writing for right now. */
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let left = false;
    void storage.load().then(() => {
      if (left) return;
      const list = storage.list();
      setAll(list);
      const activeId = storage.activeId();
      const active = activeId ? list.find((c) => c.id === activeId) : list[0];
      if (active) {
        storage.setActive(active.id);
        setCampaign(active);
      }
      setHydrated(true);
    });
    return () => {
      left = true;
    };
  }, []);

  const refresh = () => setAll(storage.list());

  /** Show a changed campaign, unless the player has moved on to another one. */
  const show = (c: Campaign) => {
    setCampaign((now) => (now?.id === c.id ? c : now));
    refresh();
  };

  /** A change the player makes beside the story. It starts from the newest saved version. */
  const change = (id: string) => (edit: (c: Campaign) => Campaign) => {
    const next = storage.update(id, edit);
    if (next) show(next);
  };

  /** After loading from the backup folder: the open campaign may have a newer version now. */
  const reload = () => {
    refresh();
    setCampaign((now) => (now && storage.get(now.id)) ?? now);
  };

  if (!hydrated) return <div className="min-h-screen bg-background" />;

  if (creatingNew || !campaign) {
    return (
      <CampaignSetup
        campaigns={all}
        onLoaded={reload}
        onCancel={campaign ? () => setCreatingNew(false) : undefined}
        onStart={(c) => {
          storage.setActive(c.id);
          setCampaign(c);
          setCreatingNew(false);
          refresh();
        }}
      >
        <SavedChronicles
          campaigns={all}
          onOpen={(c) => {
            storage.setActive(c.id);
            setCampaign(c);
            setCreatingNew(false);
          }}
        />
      </CampaignSetup>
    );
  }

  const latest = campaign.messages.filter((m) => m.role === "assistant").at(-1);
  const narratorFigure = (compact: boolean) => (
    <NarratorFigure key={campaign.id} campaign={campaign} onChange={change(campaign.id)} compact={compact} latest={latest && { id: latest.id, text: latest.content, speakers: latest.speakers }} />
  );

  return (
    <div className="flex h-dvh flex-col bg-background">
      <CampaignHeader
        campaign={campaign}
        allCampaigns={all}
        panel={panel}
        onPanel={setPanel}
        onBook={() => setBook(true)}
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
        onChange={change(campaign.id)}
        onLoaded={reload}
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
      <SaveNotice />
      {book && (
        <WorldBook
          campaign={campaign}
          locked={!!busy[campaign.id]}
          onChange={change(campaign.id)}
          onClose={() => setBook(false)}
        />
      )}
      <SceneBanner campaign={campaign} onChange={change(campaign.id)} onFilm={() => setFilm(true)}>{!wide && narratorFigure(true)}</SceneBanner>
      <div className="relative flex min-h-0 flex-1">
        <StatusList
          messages={campaign.messages}
          className="hidden w-52 shrink-0 overflow-y-auto border-r border-border px-5 py-6 lg:block xl:w-64 xl:px-6"
        />
        <ChatView
          key={campaign.id}
          campaign={campaign}
          onUpdate={show}
          onChange={change(campaign.id)}
          onBranch={(c) => {
            storage.setActive(c.id);
            setCampaign(c);
            refresh();
          }}
          offered={offered}
          onOfferTaken={() => setOffered(null)}
          film={film}
          onFilmEnd={(typed) => {
            setFilm(false);
            if (typed) setOffered(typed);
          }}
          busy={!!busy[campaign.id]}
          onBusy={(b) => setBusy((all) => ({ ...all, [campaign.id]: b }))}
        />
        {(wide || panel) && (
          <aside
            aria-label="Beside the story"
            className="absolute inset-0 z-10 flex min-h-0 flex-col bg-background lg:static lg:w-72 lg:shrink-0 xl:w-88"
          >
            {wide && <div className={panel ? "px-6 pb-4" : "px-6 pt-2"}>{narratorFigure(!!panel)}</div>}
            {panel && (
              <div key={`${panel}-${campaign.id}`} className="min-h-0 flex-1">
                {panel === "ledger" ? (
                  <LedgerPanel campaign={campaign} locked={!!busy[campaign.id]} onChange={change(campaign.id)}
                    onUse={(l) => {
                      setOffered(actionUsing(l));
                      // On a small screen the panel lies over the text box.
                      if (!window.matchMedia("(min-width: 1024px)").matches) setPanel(null);
                    }}
                  />
                ) : (
                  <AskPanel campaign={campaign} onChange={change(campaign.id)} />
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
