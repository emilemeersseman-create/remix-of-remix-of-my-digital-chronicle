import { useMemo, useState } from "react";
import { Face } from "@/components/Face";
import { facesNow } from "@/lib/feelings";
import { moodOf } from "@/lib/mood";
import { PortraitDialog } from "@/components/PortraitDialog";
import { AddItem, Editable, Heading, type Box } from "@/components/MemoryEditor";
import { DealingsLists } from "@/components/DealingsLists";
import { applyEdit, type Edit } from "@/lib/edits";
import type { Campaign, Character, GenerationEntry, LedgerEntry, Leverage } from "@/lib/types";

interface Props {
  campaign: Campaign;
  /** True while the Chronicler writes: a change now could be overwritten by its record. */
  locked: boolean;
  onChange: (change: (c: Campaign) => Campaign) => void;
  /** Start an action that uses a secret or favour. */
  onUse: (l: Leverage) => void;
}

const ENTRY: Box[] = [
  { key: "label", label: "Name", required: true },
  { key: "value", label: "Value", required: true },
  { key: "note", label: "Note" },
];
const LINE: Box[] = [{ key: "text", label: "Text", kind: "text", required: true }];
const CARD: Box[] = [
  { key: "name", label: "Name", required: true },
  { key: "aliases", label: "Also called", kind: "list" },
  { key: "who", label: "Who they are", kind: "text" },
  { key: "look", label: "Look and voice", kind: "text" },
  { key: "nature", label: "Nature", kind: "text" },
  { key: "wants", label: "Wants", kind: "text" },
  { key: "standing", label: "How they feel about you" },
  { key: "family", label: "Family", kind: "text" },
  { key: "born", label: "Born" },
  { key: "died", label: "Died" },
  { key: "lastSeen", label: "Last seen" },
  { key: "history", label: "History with you", kind: "list" },
  { key: "knows", label: "What they know", kind: "list", secret: true },
];
const NEW_CARD: Character = {
  name: "",
  aliases: [],
  who: "",
  look: "",
  wants: "",
  standing: "",
  history: [],
  knows: [],
  lastSeen: "",
};

const GENERATION: Box[] = [
  { key: "name", label: "Name", required: true },
  { key: "relation", label: "Relation", required: true },
  { key: "bornYear", label: "Born", required: true },
  { key: "diedYear", label: "Died" },
  { key: "notes", label: "Legacy", kind: "text" },
];

type EntryList = "assets" | "incomeStreams" | "expenses" | "liabilities" | "relationships";
type LineList = "keyFacts" | "chronicle";

/** Everything the AI remembers about the campaign, all of it open to correction. */
export function LedgerPanel({ campaign, locked, onChange, onUse }: Props) {
  const { world } = campaign;
  const faceOf = useMemo(() => facesNow(campaign), [campaign]);
  /** Whose portrait is open. */
  const [face, setFace] = useState<string | null>(null);
  const edit = (e: Edit) => onChange((c) => applyEdit(c, e));

  const field = (
    key: "currentDate" | "location" | "netWorth" | "currency",
    label: string,
    shown: React.ReactNode,
  ) => (
    <Editable
      boxes={[{ key: "text", label }]}
      value={{ text: world[key] }}
      name={label.toLowerCase()}
      locked={locked}
      onSave={(v) => {
        if (v.text !== world[key])
          edit({ kind: "field", key, label, old: world[key], next: String(v.text) });
      }}
    >
      {shown}
    </Editable>
  );

  const entries = (key: EntryList, title: string, empty: string) => (
    <div>
      <Heading>{title}</Heading>
      {world[key].length === 0 && (
        <div className="text-xs italic text-muted-foreground">{empty}</div>
      )}
      <ul className="space-y-1.5">
        {world[key].map((it, i) => (
          <li key={`${it.label}-${i}`} className="border-b border-border/50 pb-1.5">
            <Editable
              boxes={ENTRY}
              value={{ ...it }}
              name={it.label}
              locked={locked}
              onSave={(v) =>
                edit({
                  kind: "item",
                  key,
                  label: title,
                  old: it,
                  next: v as unknown as LedgerEntry,
                })
              }
              onDelete={() => edit({ kind: "item", key, label: title, old: it })}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words font-serif text-sm text-foreground">
                  {it.label}
                </span>
                <span className="min-w-0 break-words text-right font-mono text-xs text-gold-soft">
                  {it.value}
                </span>
              </div>
            </Editable>
          </li>
        ))}
      </ul>
      <AddItem
        boxes={ENTRY}
        label="Add"
        locked={locked}
        onSave={(v) => edit({ kind: "item", key, label: title, next: v })}
      />
    </div>
  );

  const lines = (key: LineList, title: string, style: string) => (
    <div>
      <Heading>{title}</Heading>
      <ul className="space-y-1.5">
        {world[key].map((text, i) => (
          <li key={`${i}-${text}`} className={`border-l-2 pl-3 font-serif ${style}`}>
            <Editable
              boxes={LINE}
              value={{ text }}
              name="this line"
              locked={locked}
              onSave={(v) => {
                if (v.text !== text)
                  edit({ kind: "item", key, label: title, old: text, next: v.text });
              }}
              onDelete={() => edit({ kind: "item", key, label: title, old: text })}
            >
              {text}
            </Editable>
          </li>
        ))}
      </ul>
      <AddItem
        boxes={LINE}
        label="Add"
        locked={locked}
        onSave={(v) => edit({ kind: "item", key, label: title, next: v.text })}
      />
    </div>
  );

  const nameTaken = (name: unknown, except?: Character) =>
    world.characters.some(
      (c) => c !== except && c.name.trim().toLowerCase() === String(name).trim().toLowerCase(),
    )
      ? "Someone else already has a card with that name."
      : undefined;

  const setRulings = (
    change: (rulings: NonNullable<Campaign["rulings"]>) => NonNullable<Campaign["rulings"]>,
  ) => onChange((c) => ({ ...c, rulings: change(c.rulings ?? []) }));

  return (
    <aside
      aria-label="What the AI remembers"
      className="flex h-full flex-col gap-6 overflow-y-auto border-l border-border bg-card/40 p-6"
    >
      <p className="text-xs leading-snug text-muted-foreground">
        This is what the AI remembers. Press a pencil to correct it.{" "}
        {locked && "The pencils come back once the Chronicler has finished."}
      </p>

      <div>
        <Heading>Your rulings</Heading>
        <p className="mb-2 text-xs leading-snug text-muted-foreground">
          The AI must always follow these. Add one here, from Ask, or by writing (OOC: ...) in a
          message.
        </p>
        <ul className="space-y-1.5">
          {(campaign.rulings ?? []).map((r) => (
            <li
              key={r.id}
              className="border-l-2 border-gold/60 pl-3 font-serif text-sm text-foreground/90"
            >
              <Editable
                boxes={LINE}
                value={{ text: r.text }}
                name="this ruling"
                locked={false}
                onSave={(v) =>
                  setRulings((all) =>
                    all.map((x) => (x.id === r.id ? { ...x, text: String(v.text) } : x)),
                  )
                }
                onDelete={() => setRulings((all) => all.filter((x) => x.id !== r.id))}
              >
                {r.text}
              </Editable>
            </li>
          ))}
        </ul>
        <AddItem
          boxes={LINE}
          label="Add a ruling"
          locked={false}
          onSave={(v) =>
            setRulings((all) => [
              ...all,
              { id: crypto.randomUUID(), text: String(v.text), ts: Date.now() },
            ])
          }
        />
      </div>

      <div>
        <div className="text-sm text-muted-foreground">In-world date</div>
        {field(
          "currentDate",
          "In-world date",
          <div className="font-serif text-xl text-gold-soft">{world.currentDate || "—"}</div>,
        )}
        {field(
          "location",
          "Location",
          <div className="font-serif text-sm italic text-muted-foreground">
            {world.location || "Location unknown"}
          </div>,
        )}
      </div>

      {entries("incomeStreams", "Income", "No income streams.")}
      {entries("expenses", "Expenses", "No recurring expenses.")}

      <div className="rounded border border-gold/30 bg-background/60 p-4 shadow-gold">
        <div className="text-sm text-muted-foreground">Net worth</div>
        {field(
          "netWorth",
          "Net worth",
          <div className="break-words font-serif text-3xl text-gold">
            {world.netWorth || "Unknown"}
          </div>,
        )}
        {field(
          "currency",
          "Currency",
          <div className="text-xs text-muted-foreground">
            in {world.currency || "an unknown currency"}
          </div>,
        )}
      </div>

      {entries("assets", "Assets", "No assets recorded.")}
      {entries("liabilities", "Liabilities", "No debts.")}

      <DealingsLists world={world} locked={locked} edit={edit} onUse={onUse} />

      <div>
        <Heading>Characters</Heading>
        {world.characters.length === 0 && (
          <div className="text-xs italic text-muted-foreground">No one recorded yet.</div>
        )}
        <ul className="space-y-1.5">
          {[...world.characters].reverse().map((c) => (
            <li key={c.name} className="flex items-start gap-3 border-b border-border/50 pb-1.5">
              <button
                type="button"
                onClick={() => setFace(c.name)}
                aria-label={`Portrait of ${c.name}`}
                title="Choose or paint a portrait"
                className="shrink-0 rounded-full"
              >
                <Face
                  name={c.name}
                  portrait={faceOf(c.name)}
                  size={40}
                  mood={moodOf(c.standing)}
                  className="hover:border-gold"
                />
              </button>
              <div className="min-w-0 flex-1">
                <Editable
                  boxes={CARD}
                  value={{ ...c }}
                  name={c.name}
                  locked={locked}
                  onSave={(v) =>
                    nameTaken(v.name, c) ??
                    edit({ kind: "item", key: "characters", label: "Characters", old: c, next: v })
                  }
                  onDelete={() =>
                    edit({ kind: "item", key: "characters", label: "Characters", old: c })
                  }
                >
                  <CharacterCard character={c} />
                </Editable>
              </div>
            </li>
          ))}
        </ul>
        <AddItem
          boxes={CARD.filter((b) => !b.secret)}
          label="Add someone"
          locked={locked}
          onSave={(v) =>
            nameTaken(v.name) ??
            edit({
              kind: "item",
              key: "characters",
              label: "Characters",
              next: { ...NEW_CARD, ...v },
            })
          }
        />
      </div>

      {entries("relationships", "Families and factions", "No standing recorded.")}

      {world.generations.length > 0 && (
        <div>
          <Heading>Lineage</Heading>
          <ul className="space-y-1.5">
            {world.generations.map((g) => (
              <li
                key={g.name}
                className="border-l-2 border-gold/40 pl-3 font-serif text-sm text-foreground/85"
              >
                <Editable
                  boxes={GENERATION}
                  value={{ ...g }}
                  name={g.name}
                  locked={locked}
                  onSave={(v) =>
                    edit({
                      kind: "item",
                      key: "generations",
                      label: "Lineage",
                      old: g,
                      next: v as unknown as GenerationEntry,
                    })
                  }
                  onDelete={() =>
                    edit({ kind: "item", key: "generations", label: "Lineage", old: g })
                  }
                >
                  <div className="text-foreground">
                    {g.name}{" "}
                    <span className="text-xs italic text-muted-foreground">
                      ({g.bornYear}
                      {g.diedYear ? `–${g.diedYear}` : "–present"}) · {g.relation}
                    </span>
                  </div>
                  <div className="text-xs italic text-muted-foreground">{g.notes}</div>
                </Editable>
              </li>
            ))}
          </ul>
        </div>
      )}

      {lines("keyFacts", "Key facts", "border-gold/40 text-sm italic text-foreground/85")}
      {lines("chronicle", "Chronicle", "border-gold/20 text-xs text-foreground/75")}

      <div>
        <Heading>Summary</Heading>
        <Editable
          boxes={[{ key: "text", label: "The story so far", kind: "text" }]}
          value={{ text: campaign.summary }}
          name="the summary"
          locked={locked}
          onSave={(v) => {
            if (v.text !== campaign.summary)
              edit({ kind: "summary", old: campaign.summary, next: String(v.text) });
          }}
        >
          <p className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-foreground/80">
            {campaign.summary || "Written once the story is under way."}
          </p>
        </Editable>
      </div>
      {face && (
        <PortraitDialog
          campaign={campaign}
          name={face}
          onChange={onChange}
          onClose={() => setFace(null)}
        />
      )}
    </aside>
  );
}

function CharacterCard({ character: c }: { character: Character }) {
  const details: [string, string | undefined][] = [
    ["Also called", c.aliases.join(", ")],
    ["Born", c.born],
    ["Died", c.died],
    ["Family", c.family],
    ["Look and voice", c.look],
    ["Nature", c.nature],
    ["Wants", c.wants],
    ["Last seen", c.lastSeen],
  ];
  return (
    <details>
      <summary className="cursor-pointer font-serif text-sm text-foreground">
        {c.name}
        {c.standing && <span className="text-xs italic text-gold-soft"> · {c.standing}</span>}
      </summary>
      <div className="mt-1 space-y-1 pl-3 font-serif text-xs text-foreground/80">
        {c.who && <p>{c.who}</p>}
        {details.map(
          ([label, value]) =>
            value && (
              <p key={label}>
                <span className="text-muted-foreground">{label}:</span> {value}
              </p>
            ),
        )}
        {c.history.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4">
            {c.history.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
