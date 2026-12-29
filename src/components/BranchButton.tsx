import { useState } from "react";
import { GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Must stay the same between renders, so a long story is not redrawn. */
export interface Branching {
  /** A name to start from, and what the first action will cost extra, in normal turns. */
  preview: (messageId: string) => { title: string; extraTurns: number };
  create: (messageId: string, title: string) => void;
}

/** Below a reply: copy the story up to here and try another path. */
export function BranchButton({ id, branching }: { id: string; branching: Branching }) {
  const [draft, setDraft] = useState<{ title: string; extraTurns: number } | null>(null);
  if (!draft)
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => setDraft(branching.preview(id))}
        title="Copy the story up to here and try another path. This one stays as it is."
        className="border-gold/40 font-serif text-xs uppercase tracking-[0.2em] text-gold-soft"
      >
        <GitBranch /> What if…
      </Button>
    );
  return (
    <form
      className="w-full space-y-2 rounded border border-gold/40 bg-background/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        branching.create(id, draft.title);
        setDraft(null);
      }}
    >
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">Name of the new path</span>
        <input
          autoFocus
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          className="w-full rounded border border-border bg-input px-2 py-1.5 font-serif text-sm text-foreground focus:border-gold focus:outline-none"
        />
      </label>
      <p className="text-xs leading-snug text-muted-foreground">
        The new path starts right after this reply. The original stays as it is, under Chronicles.{" "}
        {draft.extraTurns > 0 &&
          `The memory of this moment was not kept, so your first action there makes the AI read the story up to here again. That costs roughly ${draft.extraTurns} extra ${draft.extraTurns === 1 ? "turn" : "turns"}, once.`}
      </p>
      <div className="flex gap-2">
        <Button type="submit" variant="outline" size="sm" className="border-gold/50 text-gold">
          Start this path
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
