import { useState } from "react";
import { INPUT, QUIET_BUTTON, SMALL_BUTTON } from "@/components/SetupFields";
import { formInWorld, guessName, playable } from "@/lib/worlds";
import { formOf, readForm, type CampaignForm } from "@/lib/new-campaign";
import { READY_MADE, WORDS, roll, type ReadyMade } from "@/lib/ready-made";
import type { StartingPoint } from "@/lib/starting-points";
import type { Campaign } from "@/lib/types";

interface Props {
  campaigns: Campaign[];
  points: StartingPoint[];
  onDelete: (id: string) => void;
  /** Fill only these boxes. */
  onReadyMade: (p: ReadyMade) => void;
  /** Replace the whole form. */
  onForm: (form: CampaignForm) => void;
}

const SHOWN = 3;

/** Every way to begin without an empty page: ready-made, random, saved, or from an earlier campaign. */
export function StartingPoints({ campaigns, points, onDelete, onReadyMade, onForm }: Props) {
  const [all, setAll] = useState(false);
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">Or choose a starting point</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {READY_MADE.slice(0, all ? undefined : SHOWN).map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => onReadyMade(p)}
              className="group rounded border border-border bg-card p-4 text-left transition-all hover:border-gold hover:shadow-gold"
            >
              <div className="font-serif text-lg text-foreground group-hover:text-gold-soft">{p.title}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {p.era} · {p.setting.split(/,| —/)[0]}
              </div>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button type="button" className={SMALL_BUTTON} onClick={() => onReadyMade(roll())}>
            Roll a random one
          </button>
          <button type="button" className={QUIET_BUTTON} onClick={() => setAll((a) => !a)}>
            {all ? "Show fewer" : `Show all ${READY_MADE.length}`}
          </button>
        </div>
      </div>

      {points.length > 0 && (
        <div>
          <p className="mb-2 text-xs uppercase tracking-[0.3em] text-muted-foreground">Your own starting points</p>
          <ul className="space-y-2">
            {points.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded border border-border bg-card px-4 py-2">
                <button type="button" onClick={() => onForm(readForm(p.form))} className="min-w-0 flex-1 truncate text-left font-serif text-base text-foreground hover:text-gold">
                  {p.name}
                </button>
                <DeleteButton name={p.name} onDelete={() => onDelete(p.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {campaigns.length > 0 && <FromCampaign campaigns={campaigns} onForm={onForm} />}
    </div>
  );
}

function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <button type="button" className={`${QUIET_BUTTON} ${sure ? "text-destructive" : ""}`} aria-label={`Delete ${name}`} onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}>
      {sure ? "Really delete?" : "Delete"}
    </button>
  );
}

const NEW = "";

function FromCampaign({ campaigns, onForm }: { campaigns: Campaign[]; onForm: (form: CampaignForm) => void }) {
  const [id, setId] = useState("");
  const [playAs, setPlayAs] = useState(NEW);
  const source = campaigns.find((c) => c.id === id);
  return (
    <div className="space-y-3 rounded border border-border bg-card/60 p-4">
      <label className="block">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.3em] text-muted-foreground">Or start from an earlier {WORDS.one}</span>
        <select
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setPlayAs(NEW);
          }}
          className={INPUT}
        >
          <option value="">Choose one…</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {source && (
        <>
          {source.messages.length > 0 && (
            <div className="space-y-2">
              <label className="block">
                <span className="mb-1.5 block text-xs text-muted-foreground">Play someone else in the same world, after everything that happened there:</span>
                <select value={playAs} onChange={(e) => setPlayAs(e.target.value)} className={INPUT}>
                  <option value={NEW}>Someone new</option>
                  {playable(source).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                      {p.who && `, ${p.who.slice(0, 60)}`}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className={SMALL_BUTTON} onClick={() => onForm(formInWorld(source, playAs, guessName(source)))}>
                Continue in this world
              </button>
            </div>
          )}
          <button type="button" className={QUIET_BUTTON} onClick={() => onForm(formOf(source))}>
            Or use its setup again for a fresh start
          </button>
        </>
      )}
    </div>
  );
}
