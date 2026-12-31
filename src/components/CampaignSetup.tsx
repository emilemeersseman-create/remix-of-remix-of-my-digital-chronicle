import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { aboutOwnAi } from "@/lib/ai-errors";
import { useServerFn } from "@tanstack/react-start";
import { LoadBackup } from "@/components/LoadBackup";
import { Button } from "@/components/ui/button";
import { FormBox, FormContext, INPUT, QUIET_BUTTON, SMALL_BUTTON } from "@/components/SetupFields";
import { Choice, PeopleSection, PositionSection, RulesSection, SceneChoice } from "@/components/SetupSections";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { StartingPoints } from "@/components/StartingPoints";
import { compressAndUpdate, fillCharacters } from "@/lib/chronicle.functions";
import { draftCampaign } from "@/lib/draft.functions";
import { campaignFrom, emptyForm, ownWords, titleFor, withDraft, type CampaignForm, type Draft } from "@/lib/new-campaign";
import { loadPicture as pictureForAI } from "@/lib/pictures";
import { DEFAULT_TONE, WORDS } from "@/lib/ready-made";
import { startingPortraits } from "@/lib/portraits";
import { sceneOf } from "@/lib/scene";
import { startingPoints, type StartingPoint } from "@/lib/starting-points";
import { storage } from "@/lib/storage";
import { emptyWorld, PACE_OPTIONS, type Campaign } from "@/lib/types";
import { caughtUp, isBehind, worldFor } from "@/lib/worlds";

interface Props {
  campaigns: Campaign[];
  onStart: (c: Campaign) => void;
  onCancel?: () => void;
  /** Campaigns were loaded from the backup folder. */
  onLoaded: () => void;
  /** Shown above the form. */
  children?: React.ReactNode;
}

const MAX_IMAGES = 6;
const freshForm = (): CampaignForm => ({ ...emptyForm(), tone: DEFAULT_TONE });

function explain(e: unknown, otherwise: string): string {
  const msg = e instanceof Error ? e.message : "";
  if (msg.includes("RATE_LIMIT")) return "That was too quick after the last request. Wait a moment and try again.";
  if (msg.includes("PAYMENT_REQUIRED")) return "AI credits exhausted. Add credits in Settings → Workspace → Usage.";
  if (aboutOwnAi(msg)) return msg;
  return otherwise;
}

export function CampaignSetup({ campaigns, onStart, onCancel, onLoaded, children }: Props) {
  const [form, setForm] = useState<CampaignForm | null>(null);
  const [points, setPoints] = useState<StartingPoint[]>([]);
  const [rules, setRules] = useState<string[]>([]);
  const [uploads, setUploads] = useState(0);
  const [working, setWorking] = useState<"draft" | "start" | null>(null);
  const [error, setError] = useState<{ at: "draft" | "start"; text: string } | null>(null);
  const [notice, setNotice] = useState("");
  /** The form before a starting point or a draft went over it. */
  const [before, setBefore] = useState<CampaignForm | null>(null);
  /** What the AI last wrote, so asking again replaces only that. */
  const lastDraft = useRef<Draft>({});
  const started = useRef(false);

  const runDraft = useServerFn(draftCampaign);
  const runFill = useServerFn(fillCharacters);
  const runRecord = useServerFn(compressAndUpdate);

  useEffect(() => {
    let left = false;
    void startingPoints.load().then((kept) => {
      if (left) return;
      setPoints(kept.points);
      setRules(kept.rules);
      setForm(kept.draft ?? freshForm());
    });
    return () => {
      left = true;
    };
  }, []);

  useEffect(() => {
    if (!form) return;
    const timer = setTimeout(() => {
      if (!started.current) startingPoints.saveDraft(form).catch((e) => console.error("the unfinished form was not kept:", e));
    }, 400);
    return () => clearTimeout(timer);
  }, [form]);

  const change = useCallback((edit: (f: CampaignForm) => CampaignForm) => setForm((f) => f && edit(f)), []);
  const onUploading = useCallback((busy: boolean) => setUploads((n) => n + (busy ? 1 : -1)), []);
  const access = useMemo(() => form && { form, change, onUploading }, [form, change, onUploading]);

  if (!form || !access) return <div className="min-h-screen bg-background" />;

  const replace = (next: CampaignForm) => {
    setBefore(form);
    lastDraft.current = {};
    setError(null);
    setForm(next);
  };

  const keep = (saving: Promise<unknown>, done: string) => {
    setNotice(done);
    saving.catch((e) => {
      console.error("saving failed:", e);
      setNotice("This browser could not save that.");
    });
  };
  const savePoints = (next: StartingPoint[], done: string) => {
    setPoints(next);
    keep(startingPoints.savePoints(next), done);
  };
  const saveRules = (next: string[]) => {
    setRules(next);
    keep(startingPoints.saveRules(next), "");
  };

  const fillIn = async () => {
    setWorking("draft");
    setError(null);
    try {
      const images = await Promise.all((form.pictures.idea ?? []).slice(0, MAX_IMAGES).map(pictureForAI));
      const own = ownWords(form, lastDraft.current);
      if (own.tone === DEFAULT_TONE) delete own.tone;
      const bare = Object.fromEntries(
        Object.entries(own).map(([k, v]) => [k, Array.isArray(v) ? v.map((row) => ({ ...row, id: undefined })) : v]),
      );
      const draft = await runDraft({ data: { idea: form.idea, own: JSON.stringify(bare), rules: form.rules, images } });
      setBefore(form);
      const last = { ...lastDraft.current, tone: lastDraft.current.tone ?? DEFAULT_TONE };
      // The player may have typed on while the AI was writing.
      change((now) => withDraft(now, draft, last));
      lastDraft.current = draft;
    } catch (e) {
      setError({ at: "draft", text: explain(e, "The form could not be filled in. Please try again, or fill it in yourself.") });
    } finally {
      setWorking(null);
    }
  };

  const source = form.from && campaigns.find((c) => c.id === form.from!.id);

  /** The place and time in the form, for the view behind the title. */
  const view = sceneOf({ setup: { ...form, pictures: undefined }, world: emptyWorld(), messages: [] });

  const begin = async () => {
    if (working || uploads > 0) return;
    setWorking("start");
    setError(null);
    try {
      let continued: { world: Campaign["world"]; past: string } | undefined;
      if (form.from) {
        if (!source) throw new Error("gone");
        const whole = await caughtUp(source, {
          fill: (data) => runFill({ data }),
          record: (data) => runRecord({ data }) as Promise<{ world: Campaign["world"]; summary: string }>,
        });
        continued = worldFor(whole, form.from.playAs, form.from.oldName);
      }
      const fresh = storage.create(campaignFrom(form, continued));
      const portraits = await startingPortraits(fresh, form.from && source);
      const c = storage.update(fresh.id, (now) => ({ ...now, portraits })) ?? fresh;
      started.current = true;
      await startingPoints.clearDraft().catch(() => {});
      onStart(c);
    } catch (e) {
      console.error("the campaign could not be started:", e);
      setError({ at: "start", text: explain(e, form.from ? `The earlier ${WORDS.one} could not be carried over. Please try again.` : "This could not be started. Please try again.") });
      setWorking(null);
    }
  };

  return (
    <FormContext.Provider value={access}>
      <div className="relative h-[clamp(11rem,34vh,19rem)] overflow-hidden">
        <SceneBackdrop place={view.place} light={view.light} weather="clear" modern={view.modern} />
        <div className="absolute inset-x-0 bottom-4 px-5 sm:px-6">
          <div className="mx-auto w-fit max-w-3xl rounded bg-background/90 px-6 py-4 text-center">
            <h1 className="font-serif text-4xl font-medium text-gold-soft sm:text-5xl">{WORDS.heading}</h1>
            <p className="mt-1 font-serif text-xl text-foreground">{WORDS.intro}</p>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-3xl px-5 pb-16 pt-6 sm:px-6">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mb-6 rounded border border-border min-h-10 px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
          >
            ← Back to {WORDS.many}
          </button>
        )}
        {children}
        <div className="mb-8">
          <LoadBackup
            showHelp
            className={SMALL_BUTTON}
            onLoaded={() => {
              void startingPoints.load().then((kept) => {
                setPoints(kept.points);
                setRules(kept.rules);
              });
              onLoaded();
            }}
          >
            Load from your backup folder
          </LoadBackup>
        </div>

        <div className="mb-8 space-y-3 rounded border border-gold/40 bg-card/70 p-4 shadow-gold sm:p-5">
          <FormBox name="idea" label="Start from one sentence" rows={2} placeholder={WORDS.idea} />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={SMALL_BUTTON}
              disabled={!!working || uploads > 0 || (!form.idea.trim() && !form.pictures.idea?.length)}
              onClick={() => void fillIn()}
            >
              {working === "draft" ? "Filling in the form…" : "Fill in the form for me"}
            </button>
            <span className="text-xs text-muted-foreground">Costs about one turn. What you wrote yourself stays.</span>
          </div>
          {error?.at === "draft" && <Problem text={error.text} />}
        </div>

        <div className="mb-8">
          <StartingPoints
            campaigns={campaigns}
            points={points}
            onDelete={(id) => savePoints(points.filter((p) => p.id !== id), "")}
            onReadyMade={(p) => replace({ ...form, ...p })}
            onForm={replace}
          />
        </div>

        {before && (
          <p className="mb-4 text-sm text-muted-foreground">
            The form below is filled in.{" "}
            <button
              type="button"
              className="text-gold underline"
              onClick={() => {
                lastDraft.current = {};
                setForm(before);
                setBefore(null);
              }}
            >
              Put back what was there
            </button>
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void begin();
          }}
          className="space-y-5 rounded border border-border bg-card/60 p-4 shadow-gold sm:p-8"
        >
          <p className="text-xs leading-snug text-muted-foreground">
            Fill in as much or as little as you like. You can paste pictures into any box; the AI looks at each one once, which costs about a third of a turn.
          </p>
          {form.from && (
            <div className="space-y-3 rounded border border-gold/40 bg-gold/5 p-4">
              <p className="font-serif text-base text-foreground">
                {source ? (
                  <>
                    In the world of <span className="text-gold">{source.title}</span>
                    {form.from.playAs ? `, as ${form.from.playAs}` : ", as someone new"}
                  </>
                ) : (
                  `The earlier ${WORDS.one} this continues was deleted.`
                )}
              </p>
              <label className="block">
                <span className="mb-1.5 block text-xs text-muted-foreground">Name of the character you played there, who is now one of the others:</span>
                <input
                  className={INPUT}
                  value={form.from.oldName}
                  onChange={(e) => {
                    const oldName = e.target.value;
                    change((f) => ({ ...f, from: f.from && { ...f.from, oldName } }));
                  }}
                />
              </label>
              <p className="text-xs leading-snug text-muted-foreground">
                People and events come along. The old character's money and secrets do not, except what your new character already knew.
                {source && isBehind(source) && " The latest events there are not in its record yet, so starting costs about one extra turn."}
              </p>
              <button type="button" className={QUIET_BUTTON} onClick={() => change((f) => ({ ...f, from: undefined }))}>
                Start in a new world instead
              </button>
            </div>
          )}
          <FormBox name="title" label="Title" placeholder={WORDS.title} />
          <FormBox name="persona" label="Who are you?" rows={4} placeholder={WORDS.persona} />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormBox name="era" label="When" placeholder={WORDS.era} />
            <FormBox name="tone" label="Tone" />
          </div>
          <FormBox name="setting" label="Setting" rows={2} placeholder={WORDS.setting} />
          <SceneChoice />
          <PeopleSection />
          <PositionSection />
          <RulesSection library={rules} onLibrary={saveRules} />
          <div>
            <p className="mb-1.5 text-sm text-muted-foreground">Pacing: how fast does your fortune grow?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PACE_OPTIONS.map((p) => (
                <Choice key={p.id} active={form.pace === p.id} label={p.label} blurb={p.blurb} onClick={() => change((f) => ({ ...f, pace: p.id }))} />
              ))}
            </div>
          </div>

          {error?.at === "start" && <Problem text={error.text} />}
          <Button
            type="submit"
            disabled={!!working || uploads > 0 || (!!form.from && !source)}
            className="w-full rounded bg-gradient-gold px-6 py-3 font-serif text-lg font-medium tracking-wide text-ink shadow-gold transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            {uploads > 0 ? "Adding the picture…" : working === "start" ? "Preparing…" : "Begin"}
          </Button>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              className={QUIET_BUTTON}
              // The world of an earlier campaign moves on, so only the setup is kept.
              onClick={() =>
                savePoints([{ id: crypto.randomUUID(), name: titleFor(form), form: { ...form, from: undefined } }, ...points], "Saved under your own starting points.")
              }
            >
              Save as a starting point
            </button>
            <button type="button" className={QUIET_BUTTON} onClick={() => replace(freshForm())}>
              Empty the form
            </button>
            {notice && (
              <span role="status" className="text-xs text-gold-soft">
                {notice}
              </span>
            )}
          </div>
        </form>
      </div>
    </FormContext.Provider>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {text}
    </p>
  );
}
