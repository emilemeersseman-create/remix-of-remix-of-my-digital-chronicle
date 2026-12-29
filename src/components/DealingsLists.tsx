import { AddItem, Editable, Heading, type Box } from "@/components/MemoryEditor";
import { isOpen, nextId } from "@/lib/dealings";
import type { Edit } from "@/lib/edits";
import type { Leverage, Matter, WorldState } from "@/lib/types";

const OUTCOME: Box = { key: "outcome", label: "How it ended (leave empty while open)" };
const MATTER: Box[] = [
  { key: "what", label: "What must happen", kind: "text", required: true },
  { key: "who", label: "With whom" },
  { key: "due", label: "Due (in-world date)" },
];
const FAVOUR: Box[] = [
  { key: "person", label: "Who owes you", required: true },
  { key: "what", label: "What for", kind: "text", required: true },
];
const SECRET: Box[] = [
  { key: "person", label: "About whom", required: true },
  { key: "what", label: "The secret", kind: "text", required: true },
  { key: "knownBy", label: "Who knows, besides you", kind: "list" },
];
const OWN: Box[] = SECRET.filter((b) => b.key !== "person");

interface Props {
  world: WorldState;
  locked: boolean;
  edit: (e: Edit) => void;
  onUse: (l: Leverage) => void;
}

/** Loans, promises and schemes with their due dates, and what the player holds over people. */
export function DealingsLists({ world, locked, edit, onUse }: Props) {
  const section = <T extends Matter | Leverage>(
    key: "matters" | "leverage",
    title: string,
    empty: string,
    boxes: Box[],
    list: T[],
    show: (d: T) => React.ReactNode,
    add: (v: Record<string, unknown>) => unknown,
    use?: (d: T) => void,
  ) => {
    const item = (d: T) => (
      <li key={d.id} className="border-b border-border/50 pb-1.5 font-serif text-sm">
        <Editable
          boxes={[...boxes, OUTCOME]}
          value={{ ...d }}
          name={d.what}
          locked={locked}
          onSave={(next) => edit({ kind: "item", key, label: title, old: d, next })}
          onDelete={() => edit({ kind: "item", key, label: title, old: d })}
        >
          {show(d)}
          {d.outcome && <div className="text-xs italic text-muted-foreground">{d.outcome}</div>}
          {use && isOpen(d) && (
            <button
              type="button"
              disabled={locked}
              onClick={() => use(d)}
              title="Puts the start of the action in your text box"
              className="mt-1 text-xs text-gold underline underline-offset-2 hover:text-gold-soft disabled:opacity-40"
            >
              Use in my next action
            </button>
          )}
        </Editable>
      </li>
    );
    const open = list.filter(isOpen);
    const over = list.filter((d) => !isOpen(d));
    return (
      <div>
        <Heading>{title}</Heading>
        {open.length === 0 && <div className="text-xs italic text-muted-foreground">{empty}</div>}
        <ul className="space-y-1.5">{open.map(item)}</ul>
        <AddItem
          boxes={boxes}
          label="Add"
          locked={locked}
          onSave={(v) => edit({ kind: "item", key, label: title, next: add(v) })}
        />
        {over.length > 0 && (
          <details className="mt-1.5">
            <summary className="cursor-pointer text-xs text-muted-foreground">
              Ended ({over.length})
            </summary>
            <ul className="mt-1.5 space-y-1.5 opacity-70">{over.map(item)}</ul>
          </details>
        )}
      </div>
    );
  };

  const held = (l: Leverage) => (
    <>
      {l.person && <span className="text-foreground">{l.person}</span>}
      <div className="break-words text-xs text-foreground/80">{l.what}</div>
      {l.kind !== "favour" && (
        <div className="text-xs text-muted-foreground">
          {l.knownBy.length ? `Known by ${l.knownBy.join(", ")}` : "Only you know"}
        </div>
      )}
    </>
  );
  const newLeverage = (kind: Leverage["kind"]) => (v: Record<string, unknown>) => ({
    person: "",
    knownBy: [],
    ...v,
    id: nextId(world.leverage, "s"),
    kind,
  });

  return (
    <>
      {section<Matter>(
        "matters",
        "Open matters",
        "No loans, promises or schemes.",
        MATTER,
        world.matters,
        (m) => (
          <>
            <div className="break-words text-foreground">{m.what}</div>
            <div className="text-xs text-muted-foreground">
              {m.who && `With ${m.who} · `}
              <span className="text-gold-soft">{m.due ? `Due ${m.due}` : "No date"}</span>
            </div>
          </>
        ),
        (v) => ({ who: "", due: "", ...v, id: nextId(world.matters, "m") }),
      )}
      {section<Leverage>(
        "leverage",
        "Secrets you hold",
        "You have nothing on anyone.",
        SECRET,
        world.leverage.filter((l) => l.kind === "secret"),
        held,
        newLeverage("secret"),
        onUse,
      )}
      {section<Leverage>(
        "leverage",
        "Your own secrets",
        "Nothing private recorded.",
        OWN,
        world.leverage.filter((l) => l.kind === "own"),
        held,
        newLeverage("own"),
      )}
      {section<Leverage>(
        "leverage",
        "Favours owed to you",
        "Nobody owes you a favour.",
        FAVOUR,
        world.leverage.filter((l) => l.kind === "favour"),
        held,
        newLeverage("favour"),
        onUse,
      )}
    </>
  );
}
