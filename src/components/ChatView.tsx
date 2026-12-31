import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, X } from "lucide-react";
import { useRunTurn } from "@/hooks/use-run-turn";
import { compressAndUpdate, describePicture, fillCharacters, paintScene } from "@/lib/chronicle.functions";
import { nextCardBatch, promptMessages, shouldRecord, unrecordedMessages } from "@/lib/memory";
import { branch, branchTitle, rereadCost } from "@/lib/branches";
import { correctionsSince } from "@/lib/edits";
import { facesOnly } from "@/lib/face-only";
import { facesForPainter, justBefore, sceneForPainter } from "@/lib/illustration";
import { withOocRulings } from "@/lib/ooc";
import { album } from "@/lib/album";
import { newestByMessage, paintingOf, withPainting } from "@/lib/paintings";
import { lastActionIndex, undoLastAction, withCheckpoint, withoutLastReply } from "@/lib/undo";
import { contentForAI, earlierPictureNotes, picturesToDescribe } from "@/lib/picture-notes";
import { addPicture, loadPicture } from "@/lib/pictures";
import { pastedPictures } from "@/lib/pasted";
import { openingAction, withDescriptions } from "@/lib/new-campaign";
import { begin } from "@/lib/ready-made";
import { readReply, withSpeakers } from "@/lib/speakers";
import { presentNow, withWitnesses } from "@/lib/witnesses";
import { storage } from "@/lib/storage";
import { shownIn, type OwnPicture, offeredPictures, ownPictures, readPicture, withoutShown } from "@/lib/picture-box";
import { keptPace, type ScenePace } from "@/lib/scene-pace";
import { splitStatus } from "@/lib/status";
import { PaceToggle, ScenePaceSlider, usePaceShown } from "@/components/ScenePaceSlider";
import { splitSuggestions, withSuggestion } from "@/lib/suggestions";
import { narrator } from "@/lib/narrator";
import { noticeReady } from "@/lib/ready-notice";
import { ShownPicture } from "@/components/ShownPicture";
import { ScenePicture, type Illustration } from "@/components/ScenePicture";
import { messageAnchor } from "@/components/WorldBook";
import { ReadAloud } from "@/components/ReadAloud";
import { SuggestedActions } from "@/components/SuggestedActions";
import { BranchButton, type Branching } from "@/components/BranchButton";
import { FilmMode } from "@/components/FilmMode";
import { SceneStrip } from "@/components/SceneStrip";
import { StatusList } from "@/components/StatusList";
import { TurnActions } from "@/components/TurnActions";
import { PictureAttachment, PictureView } from "@/components/PictureAttachment";
import { Button } from "@/components/ui/button";
import { pictureKey, type Campaign, type ChatMessage, type Painting, type Picture, type Speaker } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onUpdate: (c: Campaign) => void;
  /** Change something beside the story, starting from the newest saved version. */
  onChange: (change: (c: Campaign) => Campaign) => void;
  /** True while the Chronicler is writing for this campaign, even if the player left and came back. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
  /** Open a "what if" path that was just made. */
  onBranch: (c: Campaign) => void;
  /** Words from the panel to put in the text box. */
  offered: string | null;
  onOfferTaken: () => void;
  /** Show the story full screen. */
  film: boolean;
  /** The player left the full screen, perhaps with words that were not sent yet. */
  onFilmEnd: (typed: string) => void;
}

/** The server accepts this many pictures per action; any others arrive as descriptions. */
const MAX_IMAGES = 6;
const PICTURE_MISSED =
  "The Chronicler could not fully read your picture, so it may be missing from this reply or from later ones. It will be tried again on your next action.";

export function ChatView({ campaign, onUpdate, onChange, busy: loading, onBusy, onBranch, offered, onOfferTaken, film, onFilmEnd }: Props) {
  const [input, setInput] = useState("");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [adding, setAdding] = useState(false);
  const [paceShown, togglePace] = usePaceShown();
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [fillingCards, setFillingCards] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [illustrations, setIllustrations] = useState<Record<string, Illustration>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const openerSent = useRef(false); // effects run twice in development

  const runTurn = useRunTurn();
  const runCompress = useServerFn(compressAndUpdate);
  const runDescribe = useServerFn(describePicture);
  const runFill = useServerFn(fillCharacters);

  const runPaint = useServerFn(paintScene);

  /** Save what the turn changed so far, and show it. */
  const persist = (turn: Campaign): Campaign => {
    const saved = storage.saveTurn(turn);
    onUpdate(saved);
    return saved;
  };

  // The dev server occasionally returns its HMR reload page (FORCE_RELOAD HTML)
  // instead of JSON while Vite is re-optimizing deps. Detect that so we can
  // retry transparently instead of surfacing raw HTML to the player.
  const isTransientReload = (e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    return msg.includes("FORCE_RELOAD") || msg.includes("<html") || msg.includes("Unexpected token");
  };

  async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (!isTransientReload(e)) throw e;
      await new Promise((r) => setTimeout(r, 800));
      return await fn();
    }
  }

  // A new reply is shown from its first line. While waiting for one, the newest action stays in view.
  const lastIsReply = campaign.messages.at(-1)?.role === "assistant";
  useEffect(() => {
    const view = scrollRef.current;
    if (!view) return;
    const reply = lastIsReply && !loading ? [...view.querySelectorAll("article")].at(-1) : undefined;
    const top = reply
      ? view.scrollTop + reply.getBoundingClientRect().top - view.getBoundingClientRect().top - 16
      : view.scrollHeight;
    view.scrollTo({ top, behavior: "smooth" });
  }, [campaign.messages.length, loading, lastIsReply]);

  // Leaving a chronicle silences it, and stops a late reply from being read.
  const shownId = useRef<string | null>(null);
  useEffect(() => {
    shownId.current = campaign.id;
    return () => {
      shownId.current = null;
      narrator.stop();
    };
  }, [campaign.id]);

  // Kick off opening narration when campaign is brand new.
  useEffect(() => {
    if (campaign.messages.length === 0 && !loading && !openerSent.current) {
      openerSent.current = true;
      void reply(campaign);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Show the AI the new pictures, and put every picture it has not described
   * yet into words. A picture that fails is skipped and tried again next turn.
   */
  async function lookAtPictures(c: Campaign, fresh: Picture[]) {
    const seen: { picture: Picture; image: string }[] = [];
    const described = new Map<string, string>();
    let missed = false;
    const all = [...(c.setup.pictures ?? []), ...c.messages.flatMap((m) => m.pictures ?? [])];
    await Promise.all(
      picturesToDescribe(all, fresh).map(async (picture) => {
        const isFresh = fresh.includes(picture);
        try {
          const image = await loadPicture(picture);
          if (isFresh) seen.push({ picture, image });
          const { description } = await runDescribe({ data: { image } });
          described.set(pictureKey(picture), description);
        } catch (e) {
          console.error("picture could not be read (will retry next turn):", e);
          if (isFresh) missed = true;
        }
      }),
    );
    // In the order the player added them, because the opening names them in that order.
    const sent = seen.sort((a, b) => fresh.indexOf(a.picture) - fresh.indexOf(b.picture)).slice(0, MAX_IMAGES);
    return {
      campaign: withDescriptions(c, described),
      images: sent.map((s) => s.image),
      shown: sent.map((s) => s.picture),
      missed,
    };
  }

  /** Give a campaign from before character cards its cards, once, from its saved messages. */
  async function fillOlderCards(c: Campaign): Promise<Campaign> {
    let next = c;
    for (let batch = nextCardBatch(next); batch; batch = nextCardBatch(next)) {
      setFillingCards(true);
      const people = await runFill({
        data: {
          setup: next.setup,
          characters: next.world.characters,
          relationships: next.world.relationships,
          messages: batch.messages.map((m) => ({ role: m.role, content: withWitnesses(contentForAI(m), m) })),
        },
      });
      next = persist({ ...next, world: { ...next.world, ...people }, charactersThrough: batch.through });
    }
    setFillingCards(false);
    return next;
  }

  /**
   * Have the Chronicler answer the newest action, or open the story when there
   * is none. When a new reply fails, `previous` brings the old one back.
   */
  async function reply(start: Campaign, previous?: Campaign) {
    setError(null);
    onBusy(true);
    let working = start;
    let answered = false;

    try {
      const isOpener = working.messages.length === 0;
      // The opening has a whole world to set up, so it is always told at the normal pace.
      const scenePace: ScenePace = isOpener ? "normal" : (working.scenePace ?? "normal");
      const seen = await lookAtPictures(working, (isOpener ? working.setup.pictures : working.messages.at(-1)?.pictures) ?? []);
      if (seen.campaign !== working) {
        working = seen.campaign;
        if (!previous) working = persist(working);
      }

      const sent = promptMessages(working);
      const firstSent = working.messages.length - sent.length;

      const offers = offeredPictures(working);
      const { narration } = await withRetry(() =>
        runTurn({
          data: {
            setup: working.setup,
            summary: working.summary,
            world: working.world,
            // The newest action goes separately, as userMessage.
            recentMessages: sent.slice(0, -1).map((m) => ({ role: m.role, content: withWitnesses(withSpeakers(splitSuggestions(contentForAI(m)).story, m), m) })),
            present: presentNow(working.messages),
            scenePace,
            userMessage: isOpener ? openingAction(working, begin, seen.shown) : contentForAI(sent[sent.length - 1]),
            images: seen.images,
            boxNotes: offers.map((p) => p.note),
            pictureNotes: earlierPictureNotes(working.messages, firstSent, working.setup.pictures),
            rulings: (working.rulings ?? []).map((r) => r.text),
            corrections: correctionsSince(working, firstSent),
          },
        }),
      );
      if (!narration.trim()) throw new Error("The Chronicler sent back an empty reply. Please try again.");

      const { content: told, shown } = readPicture(narration, offers, working.messages.at(-1)?.content);
      const aiMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        ...readReply(told),
        ...(shown && { shown }),
        ...keptPace(scenePace),
        ts: Date.now(),
      };

      working = persist({ ...working, messages: [...working.messages, aiMsg] });
      answered = true;
      if (shownId.current === working.id) narrator.autoRead(aiMsg.id, aiMsg.content, aiMsg.speakers);
      noticeReady(working.title);
      if (seen.missed) setError(PICTURE_MISSED);

      // Fold new messages into the record. Each message is folded exactly once, so
      // income and expenses are never counted twice. On failure the messages stay
      // unrecorded (and in the prompt), and the next turn tries again.
      if (shouldRecord(working)) {
        try {
          working = await fillOlderCards(working);
          const { world, summary } = await runCompress({
            data: {
              setup: working.setup,
              previousSummary: working.summary,
              world: working.world,
              // Suggestions never happened, so they stay out of the record.
              messagesToCompress: unrecordedMessages(working).map((m) => ({
                role: m.role,
                content: withWitnesses(splitSuggestions(contentForAI(m)).story, m),
              })),
              rulings: (working.rulings ?? []).map((r) => r.text),
              corrections: correctionsSince(working, working.summarizedThrough + 1),
            },
          });
          const through = working.messages.length - 1;
          working = persist({
            ...withCheckpoint(working),
            world,
            summary,
            summarizedThrough: through,
            charactersThrough: through,
          });
        } catch (e) {
          console.error("record update failed (will retry next turn):", e);
        }
      }
    } catch (e) {
      if (previous && !answered) persist(previous);
      if (!answered) noticeReady(working.title, true);
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      if (msg.includes("RATE_LIMIT")) setError("You're sending turns too quickly. Wait a moment and try again.");
      else if (msg.includes("PAYMENT_REQUIRED")) setError("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
      else if (isTransientReload(e)) setError("The connection hiccuped while reloading. Please try that action again.");
      else setError(msg);
    } finally {
      setFillingCards(false);
      onBusy(false);
    }
  }

  function send(text: string, pictures: Picture[]) {
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      ts: Date.now(),
      pictures,
    };
    const next = storage.update(campaign.id, (c) =>
      withOocRulings({ ...c, messages: [...c.messages, { ...message, ...keptPace(c.scenePace) }] }, message),
    );
    if (!next) return;
    onUpdate(next);
    void reply(next);
  }

  /** Answer the newest action again. The old reply stays saved until a new one arrives. */
  const retry = () => {
    const now = storage.get(campaign.id);
    const base = now && withoutLastReply(now);
    if (!base) return;
    narrator.stop();
    onUpdate(base);
    void reply(base, base === now ? undefined : now);
  };

  /** Take the newest action back, and return its words to the text box. */
  const undo = () => {
    const now = storage.get(campaign.id);
    const before = now && undoLastAction(now);
    if (!before) return;
    const action = now.messages[lastActionIndex(now)];
    narrator.stop();
    setError(null);
    onUpdate(storage.save(before));
    setInput((typed) => [action.content, typed.trim()].filter(Boolean).join("\n"));
    setPictures((added) => [...(action.pictures ?? []), ...added]);
    textRef.current?.focus();
  };

  // Stays the same between renders, so a long story is not redrawn while typing.
  const campaignRef = useRef(campaign);
  campaignRef.current = campaign;
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const paint = useCallback(async (id: string, content: string) => {
    const show = (illustration: Illustration) => setIllustrations((all) => ({ ...all, [id]: { ...all[id], ...illustration } }));
    show({ loading: true, error: undefined });
    try {
      const present = campaignRef.current.messages.find((m) => m.id === id)?.present;
      const faces = await facesOnly(facesForPainter(campaignRef.current, { content, present }));
      const scene = sceneForPainter(
        campaignRef.current,
        content,
        faces,
        justBefore(campaignRef.current.messages, id),
      );
      const { image, ...made } = await runPaint({ data: { scene, faces } });
      const about = { ...made, faces: faces.map((f) => f.name) };
      try {
        const painting = paintingOf(campaignRef.current, id, about);
        await album.keep(painting.id, image);
        onChange((c) => withPainting(c, painting));
        show({ loading: false, unkept: undefined });
      } catch (e) {
        console.error("the picture could not be kept:", e);
        show({ loading: false, unkept: { image, ...about } });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      show({
        loading: false,
        error: msg.includes("RATE_LIMIT")
          ? "Too many illustrations too quickly. Try again in a moment."
          : msg.includes("PAYMENT_REQUIRED")
            ? "AI credits exhausted. Add credits in Settings → Workspace → Usage."
            : msg || "The scene could not be painted.",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if ((!text && pictures.length === 0) || loading || adding) return;
    setInput("");
    setPictures([]);
    send(text, pictures);
  };

  const onFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setAdding(true);
    setError(null);
    try {
      for (const file of files) {
        const picture = await addPicture(file);
        setPictures((items) => [...items, picture]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "The picture could not be added.");
    } finally {
      setAdding(false);
    }
  };

  const own = useMemo(
    () => ownPictures({ box: campaign.box, messages: campaign.messages, setup: campaign.setup }),
    [campaign.box, campaign.messages, campaign.setup],
  );
  const painted = useMemo(() => newestByMessage(campaign.paintings), [campaign.paintings]);

  /** Take a picture from the box out of a reply. Not while the Chronicler writes, which would bring it back. */
  const hidePicture = useCallback((id: string) => changeRef.current((c) => withoutShown(c, id)), []);

  const openBranch = useRef(onBranch);
  openBranch.current = onBranch;
  const branching = useMemo<Branching>(
    () => ({
      preview: (id) => {
        const now = campaignRef.current;
        const length = now.messages.findIndex((m) => m.id === id) + 1;
        return { title: branchTitle(now, storage.list()), extraTurns: rereadCost(now, length) };
      },
      create: (id, title) => {
        const next = branch(storage.get(campaignRef.current.id) ?? campaignRef.current, id, title);
        if (next) openBranch.current(storage.save(next));
      },
    }),
    [],
  );

  useEffect(() => {
    if (!offered) return;
    setInput((typed) => [typed.trim(), offered].filter(Boolean).join(" "));
    textRef.current?.focus();
    onOfferTaken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offered]);

  // Only the newest reply offers suggestions, and only until the player answers it.
  const latest = campaign.messages.at(-1);
  const latestReply = latest?.role === "assistant" ? latest.content : "";
  const suggestions = useMemo(() => splitSuggestions(latestReply).suggestions, [latestReply]);

  const pick = (text: string) => {
    setInput((current) => withSuggestion(current, text, suggestions));
    textRef.current?.focus();
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      {film && (
        <FilmMode
          campaign={campaign}
          loading={loading}
          error={error}
          unkept={latest && illustrations[latest.id]?.unkept?.image}
          onSend={(text) => send(text, [])}
          onClose={onFilmEnd}
        />
      )}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="space-y-8">
          {(campaign.setup.pictures?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-3">
              {campaign.setup.pictures?.map((picture) => <PictureAttachment key={picture.id} compact picture={picture} />)}
            </div>
          )}
          {campaign.messages.length === 0 && !loading && (
            <div className="text-center font-serif italic text-muted-foreground">
              The ink is wet. The chronicle waits.
            </div>
          )}
          {campaign.messages.map((m) => (
            <MessageItem key={m.id} id={m.id} role={m.role} content={m.content} speakers={m.speakers} pictures={m.pictures} illustration={illustrations[m.id]} painting={painted.get(m.id)} own={shownIn(m, own)} by={m.shown?.by} onHidePicture={m.shown && !loading ? hidePicture : undefined} onPaint={paint} branching={branching} />
          ))}
          {loading && (
            <div className="divider-ornament text-sm italic">
              <span>{fillingCards ? "writing cards for the people you met earlier, this happens once…" : "the Chronicler writes…"}</span>
            </div>
          )}
          {error && (
            <div className="rounded border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive-foreground">
              {error}
            </div>
          )}
          <StatusList
            messages={campaign.messages}
            className="rounded border border-border p-4 lg:hidden"
          />
          {!loading && <SceneStrip campaign={campaign} onChange={onChange} />}
          {!loading && <TurnActions campaign={campaign} onUndo={undo} onRetry={retry} />}
          {!loading && campaign.messages.length === 0 && error && (
            <Button type="button" variant="outline" onClick={retry}>
              Try again
            </Button>
          )}
        </div>
      </div>

      <form onSubmit={onSubmit} className="border-t border-border bg-card/60 p-4">
        <SuggestedActions suggestions={suggestions} disabled={loading} onPick={pick} />
        {paceShown && <ScenePaceSlider pace={campaign.scenePace} onPace={(scenePace) => onChange((c) => ({ ...c, scenePace }))} />}
        {pictures.length > 0 && (
          <div className="mb-3 flex gap-2 overflow-x-auto">
            {pictures.map((picture) => (
              <div key={picture.id} className="relative shrink-0">
                <PictureView picture={picture} className="h-24 w-24 object-cover" />
                <button
                  type="button"
                  onClick={() => setPictures((items) => items.filter((p) => p.id !== picture.id))}
                  aria-label={`Remove ${picture.name}`}
                  className="absolute right-1 top-1 rounded bg-background/80 p-1 text-foreground hover:text-gold"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={loading || adding}
            aria-label="Add picture"
            title="Add picture"
            className="rounded border border-border px-3 text-muted-foreground hover:border-gold hover:text-gold disabled:opacity-50"
          >
            <ImagePlus className="h-5 w-5" />
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-label="Picture file"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void onFiles(files);
            }}
          />
          <textarea
            ref={textRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => void onFiles(pastedPictures(e))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSubmit(e as unknown as React.FormEvent);
              }
            }}
            placeholder={campaign.scenePace === "talk" ? "What do you say?" : "What do you do? You can also paste a picture."}
            rows={2}
            disabled={loading}
            className="min-w-0 flex-1 resize-none rounded border border-border bg-input px-4 py-3 font-serif text-base text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || adding || (!input.trim() && pictures.length === 0)}
            className="rounded bg-gradient-gold px-6 font-serif text-base font-medium tracking-wide text-ink shadow-gold transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {campaign.scenePace === "talk" ? "Say" : "Act"}
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-xs text-muted-foreground">
          <PaceToggle pace={campaign.scenePace} shown={paceShown} onToggle={togglePace} />
          <span>Enter to act · Shift+Enter for a new line · (OOC: ...) to instruct the AI</span>
        </div>
      </form>
    </div>
  );
}

const MessageItem = memo(function MessageItem({
  id,
  role,
  content,
  speakers,
  pictures,
  illustration,
  painting,
  own,
  by,
  onHidePicture,
  onPaint,
  branching,
}: {
  id: string;
  role: string;
  content: string;
  speakers?: Speaker[];
  pictures?: Picture[];
  illustration?: Illustration;
  painting?: Painting;
  /** The player's own picture that came with this reply, and who gave it. */
  own?: OwnPicture;
  by?: string;
  onHidePicture?: (messageId: string) => void;
  onPaint: (id: string, content: string) => void;
  branching: Branching;
}) {
  return role === "assistant" ? (
    <article id={messageAnchor(id)} className="prose-chronicle scroll-mt-4">
      <ReactMarkdown>{splitStatus(content).story}</ReactMarkdown>
      {own && <ShownPicture picture={own} by={by} onHide={onHidePicture && (() => onHidePicture(id))} />}
      <ScenePicture illustration={illustration} painting={painting} />
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <ReadAloud id={id} text={content} speakers={speakers} />
        <Button
          type="button"
          variant="outline"
          disabled={illustration?.loading}
          onClick={() => onPaint(id, content)}
          title="A lifelike picture with the faces you gave people. Costs about as much as two or three turns"
          className="border-gold/40 text-[13px] text-gold-soft"
        >
          {illustration?.loading ? "Painting the scene…" : illustration?.unkept || painting ? "Paint again" : "Illustrate this scene"}
        </Button>
        <BranchButton id={id} branching={branching} />
      </div>
    </article>
  ) : (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded border border-gold/30 bg-secondary/60 px-4 py-2.5 font-serif text-base italic text-foreground/90">
        {content}
        {pictures?.map((picture) => (
          <PictureView key={picture.id} picture={picture} className="mt-2 max-h-72 object-contain" />
        ))}
      </div>
    </div>
  );
});
