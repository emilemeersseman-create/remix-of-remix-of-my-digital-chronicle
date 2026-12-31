import { useEffect, useRef, useState } from "react";
import { aboutOwnAi } from "@/lib/ai-errors";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { askOutside } from "@/lib/chronicle.functions";
import { correctionsSince } from "@/lib/edits";
import { contentForAI } from "@/lib/picture-notes";
import { splitSuggestions } from "@/lib/suggestions";
import type { Aside, Campaign } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
}

/** Sent along with a question: enough to understand it, and no more, to keep it cheap. */
const RECENT_MESSAGES = 4;
const EARLIER_QUESTIONS = 3;

const BUTTON =
  "rounded border border-gold/50 bg-gold/10 min-h-10 px-3.5 text-[13px] text-gold hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50";
const BOX =
  "w-full resize-none rounded border border-border bg-input px-3 py-2 font-serif text-sm text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none disabled:opacity-50";

/** Questions outside the story. An answer enters the story only when the player adds it. */
export function AskPanel({ campaign, onChange }: Props) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = useServerFn(askOutside);
  const endRef = useRef<HTMLDivElement>(null);
  const asides = campaign.asides ?? [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [asides.length, asking]);

  const submit = async () => {
    const text = question.trim();
    if (!text || asking) return;
    setQuestion("");
    setError(null);
    setAsking(text);
    try {
      const { messages } = campaign;
      const { answer, note } = await ask({
        data: {
          setup: campaign.setup,
          summary: campaign.summary,
          world: campaign.world,
          recentMessages: messages
            .slice(-RECENT_MESSAGES)
            .map((m) => ({ role: m.role, content: splitSuggestions(contentForAI(m)).story })),
          earlier: asides
            .slice(-EARLIER_QUESTIONS)
            .map((a) => ({ question: a.question, answer: a.answer })),
          question: text,
          rulings: (campaign.rulings ?? []).map((r) => r.text),
          corrections: correctionsSince(campaign, messages.length - RECENT_MESSAGES),
        },
      });
      const aside: Aside = { id: crypto.randomUUID(), question: text, answer, note };
      onChange((c) => ({ ...c, asides: [...(c.asides ?? []), aside] }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setQuestion(text);
      setError(
        msg.includes("RATE_LIMIT")
          ? "Too many questions too quickly. Wait a moment and ask again."
          : msg.includes("PAYMENT_REQUIRED")
            ? "AI credits exhausted. Add credits in Settings → Workspace → Usage."
            : aboutOwnAi(msg)
              ? msg
              : "The question could not be answered. Please ask again.",
      );
    } finally {
      setAsking(null);
    }
  };

  const add = (aside: Aside, text: string) =>
    onChange((c) => ({
      ...c,
      rulings: [...(c.rulings ?? []), { id: crypto.randomUUID(), text, ts: Date.now() }],
      asides: c.asides?.map((a) => (a.id === aside.id ? { ...a, added: true } : a)),
    }));

  return (
    <aside
      aria-label="Ask outside the story"
      className="flex h-full flex-col border-l border-border bg-card/40"
    >
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        <p className="text-xs leading-snug text-muted-foreground">
          Ask anything about the period or the campaign. No time passes, and nothing enters the
          story unless you add it. Each question costs up to about one turn.
        </p>
        {asides.map((a) => (
          <div key={a.id} className="space-y-2">
            <p className="font-serif text-sm italic text-gold-soft">{a.question}</p>
            <div className="prose-chronicle !text-sm">
              <ReactMarkdown>{a.answer}</ReactMarkdown>
            </div>
            <AddToStory aside={a} onAdd={(text) => add(a, text)} />
            <button
              type="button"
              onClick={() =>
                onChange((c) => ({ ...c, asides: c.asides?.filter((x) => x.id !== a.id) }))
              }
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Remove this question
            </button>
          </div>
        ))}
        {asking && (
          <div>
            <p className="font-serif text-sm italic text-gold-soft">{asking}</p>
            <p className="mt-2 text-xs italic text-muted-foreground">Looking into it…</p>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form
        className="space-y-2 border-t border-border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <textarea
          aria-label="Your question"
          className={BOX}
          rows={3}
          value={question}
          disabled={!!asking}
          placeholder="Which currency did they use here?"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <button type="submit" disabled={!!asking || !question.trim()} className={BUTTON}>
          Ask
        </button>
      </form>
    </aside>
  );
}

function AddToStory({ aside, onAdd }: { aside: Aside; onAdd: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (aside.added)
    return (
      <p className="text-xs text-gold-soft">
        Added to the story. You can change it under "Your rulings".
      </p>
    );
  if (draft === null)
    return (
      <button type="button" className={BUTTON} onClick={() => setDraft(aside.note || aside.answer)}>
        Add to the story
      </button>
    );
  return (
    <div className="space-y-2 rounded border border-gold/40 bg-background/70 p-3">
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">
          The Chronicler must follow this from now on:
        </span>
        <textarea
          className={BOX}
          rows={Math.min(10, Math.max(3, Math.ceil(draft.length / 36)))}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          className={BUTTON}
          disabled={!draft.trim()}
          onClick={() => onAdd(draft.trim())}
        >
          Add
        </button>
        <button
          type="button"
          onClick={() => setDraft(null)}
          className="px-2 text-sm text-muted-foreground hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
