import { useState, type ReactNode } from "react";
import { Pencil, Plus } from "lucide-react";

/** One box in an edit form. `list` boxes hold one item per line. */
export interface Box {
  key: string;
  label: string;
  kind?: "line" | "text" | "list";
  /** Hidden behind a click, because reading it could spoil the story. */
  secret?: boolean;
  required?: boolean;
}

type Values = Record<string, unknown>;

const INPUT =
  "w-full rounded border border-border bg-input px-2 py-1.5 font-serif text-sm text-foreground focus:border-gold focus:outline-none";
const BUTTON = "rounded border px-2.5 py-1 text-[10px] uppercase tracking-[0.2em]";

export function Heading({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-xs uppercase tracking-[0.3em] text-gold/80">{children}</div>;
}

function EditForm({
  boxes,
  value,
  onSave,
  onDelete,
  onClose,
}: {
  boxes: Box[];
  value: Values;
  /** Returns a problem to show, or nothing when saved. */
  onSave: (next: Values) => string | void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      boxes.map((b) => [
        b.key,
        b.kind === "list"
          ? ((value[b.key] as string[]) ?? []).join("\n")
          : String(value[b.key] ?? ""),
      ]),
    ),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const save = () => {
    const missing = boxes.find((b) => b.required && !draft[b.key].trim());
    if (missing) return setProblem(`${missing.label} can't be empty.`);
    const next: Values = { ...value };
    for (const b of boxes) {
      const text = draft[b.key];
      if (b.kind === "list")
        next[b.key] = text
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
      // An optional value that was never there stays absent.
      else if (text.trim() || value[b.key] !== undefined || b.required) next[b.key] = text.trim();
    }
    const refused = onSave(next);
    if (refused) setProblem(refused);
    else onClose();
  };

  const field = (b: Box) => (
    <label key={b.key} className="block">
      <span className="mb-1 block text-xs text-muted-foreground">
        {b.label}
        {b.kind === "list" && " (one per line)"}
      </span>
      {b.kind === "text" || b.kind === "list" ? (
        <textarea
          className={INPUT}
          rows={Math.min(
            12,
            Math.max(2, Math.ceil(draft[b.key].length / 38), draft[b.key].split("\n").length),
          )}
          value={draft[b.key]}
          onChange={(e) => setDraft({ ...draft, [b.key]: e.target.value })}
        />
      ) : (
        <input
          className={INPUT}
          value={draft[b.key]}
          onChange={(e) => setDraft({ ...draft, [b.key]: e.target.value })}
        />
      )}
    </label>
  );
  const secrets = boxes.filter((b) => b.secret);

  return (
    <form
      className="space-y-2 rounded border border-gold/40 bg-background/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {boxes.filter((b) => !b.secret).map(field)}
      {secrets.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-muted-foreground">
            Show secrets (may spoil the story)
          </summary>
          <div className="mt-2 space-y-2">{secrets.map(field)}</div>
        </details>
      )}
      {problem && (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={`${BUTTON} border-gold/50 bg-gold/10 text-gold hover:bg-gold/20`}
        >
          Save
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`${BUTTON} border-border text-muted-foreground hover:text-foreground`}
        >
          Cancel
        </button>
        {onDelete && (
          <button
            type="button"
            onClick={() => (confirming ? onDelete() : setConfirming(true))}
            className={`${BUTTON} ml-auto border-border text-muted-foreground hover:border-destructive hover:text-destructive`}
          >
            {confirming ? "Really remove?" : "Remove"}
          </button>
        )}
      </div>
    </form>
  );
}

/** Something the AI remembers, with a pencil that opens a form to change it. */
export function Editable({
  boxes,
  value,
  name,
  locked,
  onSave,
  onDelete,
  children,
}: {
  boxes: Box[];
  value: Values;
  /** What is being edited, for screen readers and the tooltip. */
  name: string;
  locked: boolean;
  onSave: (next: Values) => string | void;
  onDelete?: () => void;
  children: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  if (editing && !locked)
    return (
      <EditForm
        boxes={boxes}
        value={value}
        onSave={onSave}
        onDelete={
          onDelete &&
          (() => {
            setEditing(false);
            onDelete();
          })
        }
        onClose={() => setEditing(false)}
      />
    );
  return (
    <div className="group flex items-start gap-2">
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        disabled={locked}
        onClick={() => setEditing(true)}
        aria-label={`Correct ${name}`}
        title={locked ? "Wait until the Chronicler has finished" : `Correct ${name}`}
        className="shrink-0 rounded p-1 text-muted-foreground/60 hover:text-gold-soft focus-visible:text-gold-soft group-hover:text-muted-foreground disabled:opacity-30"
      >
        <Pencil className="h-3 w-3" />
      </button>
    </div>
  );
}

/** Adds a new item to a list. */
export function AddItem({
  boxes,
  label,
  locked,
  onSave,
}: {
  boxes: Box[];
  label: string;
  locked: boolean;
  onSave: (next: Values) => string | void;
}) {
  const [adding, setAdding] = useState(false);
  if (adding && !locked)
    return (
      <div className="mt-2">
        <EditForm boxes={boxes} value={{}} onSave={onSave} onClose={() => setAdding(false)} />
      </div>
    );
  return (
    <button
      type="button"
      disabled={locked}
      onClick={() => setAdding(true)}
      className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground hover:text-gold-soft disabled:opacity-30"
    >
      <Plus className="h-3 w-3" /> {label}
    </button>
  );
}
