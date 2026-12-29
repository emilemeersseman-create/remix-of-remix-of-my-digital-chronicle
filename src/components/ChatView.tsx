import { memo, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, X } from "lucide-react";
import { playTurn, compressAndUpdate, describePicture, fillCharacters } from "@/lib/chronicle.functions";
import { nextCardBatch, promptMessages, shouldRecord, unrecordedMessages } from "@/lib/memory";
import { contentForAI, earlierPictureNotes, picturesToDescribe } from "@/lib/picture-notes";
import { addPicture, loadPicture } from "@/lib/pictures";
import { storage } from "@/lib/storage";
import { splitSuggestions, withSuggestion } from "@/lib/suggestions";
import { narrator } from "@/lib/narrator";
import { ReadAloud } from "@/components/ReadAloud";
import { SuggestedActions } from "@/components/SuggestedActions";
import type { Campaign, ChatMessage, Picture } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onUpdate: (c: Campaign) => void;
}

/** The server accepts this many pictures per action; any others arrive as descriptions. */
const MAX_IMAGES = 6;
const PICTURE_MISSED =
  "The Chronicler could not fully read your picture, so it may be missing from this reply or from later ones. It will be tried again on your next action.";

function withDescriptions(c: Campaign, described: Map<string, string>): Campaign {
  if (described.size === 0) return c;
  const update = (p: Picture): Picture =>
    described.has(p.id) ? { ...p, description: described.get(p.id) } : p;
  return {
    ...c,
    messages: c.messages.map((m) => (m.pictures?.length ? { ...m, pictures: m.pictures.map(update) } : m)),
  };
}

export function ChatView({ campaign, onUpdate }: Props) {
  const [input, setInput] = useState("");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [adding, setAdding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [loading, setLoading] = useState(false);
  const [fillingCards, setFillingCards] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openerSent = useRef(false); // effects run twice in development

  const runTurn = useServerFn(playTurn);
  const runCompress = useServerFn(compressAndUpdate);
  const runDescribe = useServerFn(describePicture);
  const runFill = useServerFn(fillCharacters);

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

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [campaign.messages.length, loading]);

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
      void send("Begin the chronicle. Set the scene of where I am, what I have, and what I am about to do.", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Show the AI the new pictures, and put every picture it has not described
   * yet into words. A picture that fails is skipped and tried again next turn.
   */
  async function lookAtPictures(c: Campaign, fresh: Picture[]) {
    const images: string[] = [];
    const described = new Map<string, string>();
    let missed = false;
    const all = c.messages.flatMap((m) => m.pictures ?? []);
    await Promise.all(
      picturesToDescribe(all, fresh).map(async (picture) => {
        const isFresh = fresh.includes(picture);
        try {
          const image = await loadPicture(picture);
          if (isFresh) images.push(image);
          const { description } = await runDescribe({ data: { image } });
          described.set(picture.id, description);
        } catch (e) {
          console.error("picture could not be read (will retry next turn):", e);
          if (isFresh) missed = true;
        }
      }),
    );
    return { campaign: withDescriptions(c, described), images: images.slice(0, MAX_IMAGES), missed };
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
          messages: batch.messages.map((m) => ({ role: m.role, content: contentForAI(m) })),
        },
      });
      next = { ...next, world: { ...next.world, ...people }, charactersThrough: batch.through };
      storage.save(next);
      onUpdate(next);
    }
    setFillingCards(false);
    return next;
  }

  async function send(userText: string, isOpener = false, pictures: Picture[] = []) {
    setError(null);
    setLoading(true);

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userText,
      ts: Date.now(),
      pictures,
    };

    // Snapshot pre-send state, then optimistically add user message.
    let working: Campaign = isOpener
      ? campaign
      : { ...campaign, messages: [...campaign.messages, userMsg] };

    if (!isOpener) {
      storage.save(working);
      onUpdate(working);
    }

    try {
      const seen = await lookAtPictures(working, pictures);
      if (seen.campaign !== working) {
        working = seen.campaign;
        storage.save(working);
        onUpdate(working);
      }

      const sent = promptMessages(working);
      // Remove the just-added user message from history (it's sent as userMessage).
      const recent = isOpener
        ? []
        : sent.slice(0, -1).map((m) => ({ role: m.role, content: contentForAI(m) }));

      const { narration } = await withRetry(() =>
        runTurn({
          data: {
            setup: working.setup,
            summary: working.summary,
            world: working.world,
            recentMessages: recent,
            userMessage: isOpener ? userText : contentForAI(sent[sent.length - 1]),
            images: seen.images,
            pictureNotes: earlierPictureNotes(working.messages, working.messages.length - sent.length),
          },
        }),
      );

      const aiMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: narration,
        ts: Date.now(),
      };

      working = { ...working, messages: [...working.messages, aiMsg] };
      storage.save(working);
      onUpdate(working);
      if (shownId.current === working.id) narrator.autoRead(aiMsg.id, aiMsg.content);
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
                content: splitSuggestions(contentForAI(m)).story,
              })),
            },
          });
          const through = working.messages.length - 1;
          working = { ...working, world, summary, summarizedThrough: through, charactersThrough: through };
          storage.save(working);
          onUpdate(working);
        } catch (e) {
          console.error("record update failed (will retry next turn):", e);
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      if (msg.includes("RATE_LIMIT")) setError("You're sending turns too quickly. Wait a moment and try again.");
      else if (msg.includes("PAYMENT_REQUIRED")) setError("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
      else if (isTransientReload(e)) setError("The connection hiccuped while reloading. Please try that action again.");
      else setError(msg);
    } finally {
      setLoading(false);
      setFillingCards(false);
    }
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if ((!text && pictures.length === 0) || loading || adding) return;
    setInput("");
    setPictures([]);
    void send(text, false, pictures);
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

  // Only the newest reply offers suggestions, and only until the player answers it.
  const latest = campaign.messages.at(-1);
  const latestReply = latest?.role === "assistant" ? latest.content : "";
  const suggestions = useMemo(() => splitSuggestions(latestReply).suggestions, [latestReply]);

  const pick = (text: string) => {
    setInput((current) => withSuggestion(current, text, suggestions));
    textRef.current?.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-8 py-10">
        <div className="mx-auto max-w-3xl space-y-8">
          {campaign.messages.length === 0 && !loading && (
            <div className="text-center font-serif italic text-muted-foreground">
              The ink is wet. The chronicle waits.
            </div>
          )}
          {campaign.messages.map((m) => (
            <MessageItem key={m.id} id={m.id} role={m.role} content={m.content} pictures={m.pictures} />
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
        </div>
      </div>

      <form onSubmit={onSubmit} className="border-t border-border bg-card/60 p-4">
        <SuggestedActions suggestions={suggestions} disabled={loading} onPick={pick} />
        {pictures.length > 0 && (
          <div className="mx-auto mb-3 flex max-w-3xl gap-2 overflow-x-auto">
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
        <div className="mx-auto flex max-w-3xl gap-3">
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
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSubmit(e as unknown as React.FormEvent);
              }
            }}
            placeholder="What do you do?"
            rows={2}
            disabled={loading}
            className="flex-1 resize-none rounded border border-border bg-input px-4 py-3 font-serif text-base text-foreground placeholder:text-muted-foreground/60 focus:border-gold focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || adding || (!input.trim() && pictures.length === 0)}
            className="rounded bg-gradient-gold px-6 font-serif text-base font-medium tracking-wide text-ink shadow-gold transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Act
          </button>
        </div>
        <div className="mx-auto mt-2 max-w-3xl text-center text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
          Enter to act · Shift+Enter for a new line
        </div>
      </form>
    </div>
  );
}

function PictureView({ picture, className }: { picture: Picture; className: string }) {
  const [src, setSrc] = useState<string>();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    loadPicture(picture).then(
      (url) => active && setSrc(url),
      () => active && setMissing(true),
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture.id]);
  return src ? (
    <img src={src} alt={picture.name} className={`rounded border border-gold/30 ${className}`} />
  ) : (
    <div className="p-2 text-xs text-muted-foreground">
      {missing ? "This picture is not saved in this browser." : "Loading picture…"}
    </div>
  );
}

const MessageItem = memo(function MessageItem({
  id,
  role,
  content,
  pictures,
}: {
  id: string;
  role: string;
  content: string;
  pictures?: Picture[];
}) {
  return role === "assistant" ? (
    <article className="prose-chronicle">
      <ReactMarkdown>{splitSuggestions(content).story}</ReactMarkdown>
      <div className="mt-3">
        <ReadAloud id={id} text={content} />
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
