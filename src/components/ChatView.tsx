import { memo, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { playTurn, compressAndUpdate } from "@/lib/chronicle.functions";
import { storage } from "@/lib/storage";
import type { Campaign, ChatMessage } from "@/lib/types";

const KEEP_RECENT = 12; // verbatim recent messages sent to AI
const COMPRESS_TRIGGER = 20; // when uncompressed messages exceed this, compress

interface Props {
  campaign: Campaign;
  onUpdate: (c: Campaign) => void;
}

export function ChatView({ campaign, onUpdate }: Props) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const runTurn = useServerFn(playTurn);
  const runCompress = useServerFn(compressAndUpdate);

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

  // Kick off opening narration when campaign is brand new.
  useEffect(() => {
    if (campaign.messages.length === 0 && !loading) {
      void send("Begin the chronicle. Set the scene of where I am, what I have, and what I am about to do.", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(userText: string, isOpener = false) {
    setError(null);
    setLoading(true);

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userText,
      ts: Date.now(),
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
      // Build recent window — slice from messages AFTER summarizedThrough.
      const tail = working.messages.slice(Math.max(working.summarizedThrough + 1, working.messages.length - KEEP_RECENT));
      // Remove the just-added user message from history (it's sent as userMessage).
      const recent = isOpener
        ? []
        : tail.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));

      const { narration } = await withRetry(() =>
        runTurn({
          data: {
            setup: working.setup,
            summary: working.summary,
            world: working.world,
            recentMessages: recent,
            userMessage: userText,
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

      // Compression pass: if uncompressed grows too large, summarize the older half.
      const uncompressedCount = working.messages.length - (working.summarizedThrough + 1);
      if (uncompressedCount > COMPRESS_TRIGGER) {
        const compressUpTo = working.messages.length - KEEP_RECENT; // keep last KEEP_RECENT verbatim
        const slice = working.messages.slice(working.summarizedThrough + 1, compressUpTo);
        if (slice.length > 0) {
          try {
            const { world, summary } = await runCompress({
              data: {
                setup: working.setup,
                previousSummary: working.summary,
                world: working.world,
                messagesToCompress: slice.map((m) => ({ role: m.role, content: m.content })),
              },
            });
            working = {
              ...working,
              world,
              summary,
              summarizedThrough: compressUpTo - 1,
            };
            storage.save(working);
            onUpdate(working);
          } catch (e) {
            console.error("compression failed (non-fatal):", e);
          }
        }
      } else if (working.messages.length % 4 === 0) {
        // Lightweight world refresh every few turns even before compression triggers
        try {
          const slice = working.messages.slice(working.summarizedThrough + 1);
          const { world, summary } = await runCompress({
            data: {
              setup: working.setup,
              previousSummary: working.summary,
              world: working.world,
              messagesToCompress: slice.map((m) => ({ role: m.role, content: m.content })),
            },
          });
          working = { ...working, world, summary };
          storage.save(working);
          onUpdate(working);
        } catch { /* ignore */ }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      if (msg.includes("RATE_LIMIT")) setError("You're sending turns too quickly. Wait a moment and try again.");
      else if (msg.includes("PAYMENT_REQUIRED")) setError("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
      else if (isTransientReload(e)) setError("The connection hiccuped while reloading. Please try that action again.");
      else setError(msg);
    } finally {
      setLoading(false);
    }
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    void send(text);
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
            <MessageItem key={m.id} role={m.role} content={m.content} />
          ))}
          {loading && (
            <div className="divider-ornament text-sm italic">
              <span>the Chronicler writes…</span>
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
        <div className="mx-auto flex max-w-3xl gap-3">
          <textarea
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
            disabled={loading || !input.trim()}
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

const MessageItem = memo(function MessageItem({ role, content }: { role: string; content: string }) {
  return role === "assistant" ? (
    <article className="prose-chronicle">
      <ReactMarkdown>{content}</ReactMarkdown>
    </article>
  ) : (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded border border-gold/30 bg-secondary/60 px-4 py-2.5 font-serif text-base italic text-foreground/90">
        {content}
      </div>
    </div>
  );
});
