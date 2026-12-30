import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { DragView } from "@/components/DragView";
import { Face } from "@/components/Face";
import { Button } from "@/components/ui/button";
import { whyFailed } from "@/lib/ai-errors";
import { withTies } from "@/lib/characters";
import { applyEdit } from "@/lib/edits";
import { facesNow } from "@/lib/feelings";
import { MOODS } from "@/lib/mood";
import { findTies } from "@/lib/ties.functions";
import { RECENT } from "@/lib/undo";
import { cardsForTies, mostImportant, spread, webOf, type Bond } from "@/lib/web";
import type { Campaign, TieKind } from "@/lib/types";

interface Props {
  campaign: Campaign;
  /** True while the Chronicler is writing, when the record must not change. */
  locked: boolean;
  onChange: (change: (c: Campaign) => Campaign) => void;
}

const KINDS: Record<TieKind, { label: string; color: string; dash?: string }> = {
  love: { label: "loves", color: "oklch(0.7 0.17 5)" },
  friend: { label: "friend of", color: "oklch(0.74 0.14 150)" },
  hate: { label: "hates", color: "oklch(0.62 0.22 27)", dash: "9 5" },
  owes: { label: "owes", color: "oklch(0.8 0.15 75)", dash: "2 6" },
  family: { label: "family", color: "oklch(0.75 0.1 240)" },
  "works for": { label: "works for", color: "oklch(0.75 0.03 80)", dash: "12 4 2 4" },
};
/** Bonds that count both ways, so they get no arrow. */
const MUTUAL = new Set<TieKind>(["family", "friend"]);
const FACE = 60;
const FEW = 24;

/** Who loves, hates, owes or is related to whom, with the player in the middle. */
export function RelationshipWeb({ campaign, locked, onChange }: Props) {
  const web = useMemo(() => webOf({ world: campaign.world }), [campaign.world]);
  const [everyone, setEveryone] = useState(false);
  const shown = useMemo(() => (everyone ? web : mostImportant(web, FEW)), [web, everyone]);
  const layout = useMemo(() => spread(shown), [shown]);
  const faceOf = useMemo(() => facesNow(campaign), [campaign]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [note, setNote] = useState("");
  const runFind = useServerFn(findTies);

  if (web.people.length === 0)
    return (
      <p className="max-w-prose font-serif text-lg text-muted-foreground">
        Nobody is on record yet. People appear here once the story has written them down, a few turns after you meet
        them.
      </p>
    );

  const cards = campaign.world.characters;
  const person = web.people.find((p) => p.card.name === chosen);
  const own = person ? web.bonds.filter((b) => b.from === chosen || b.to === chosen) : [];
  const close = new Set(own.flatMap((b) => [b.from, b.to]));
  const faded = (name: string) => !!person && name !== chosen && !close.has(name);

  const look = async () => {
    setLooking(true);
    setNote("");
    try {
      const { updates } = await runFind({ data: { cards: cardsForTies(cards) } });
      onChange((c) => {
        const add = <T extends Pick<Campaign, "world">>(r: T): T => ({
          ...r,
          world: { ...r.world, characters: withTies(r.world.characters, updates) },
        });
        // The newest earlier records too, so that an undo doesn't lose them.
        return { ...add(c), checkpoints: c.checkpoints?.map((k, i, all) => (i < all.length - RECENT ? k : add(k))) };
      });
      const count = updates.reduce((n, u) => n + (u.ties?.length ?? 0), 0);
      setNote(count > 0 ? `${count === 1 ? "One bond" : `${count} bonds`} found on the cards.` : "The cards don't mention any bonds between people yet.");
    } catch (e) {
      console.error("no bonds found:", e);
      setNote(whyFailed(e, "That did not work. Please try again."));
    } finally {
      setLooking(false);
    }
  };

  const remove = (b: Bond) => {
    const card = cards.find((c) => c.name === b.from);
    if (!card || !b.tie) return;
    onChange((c) =>
      applyEdit(c, {
        kind: "item",
        key: "characters",
        label: "characters",
        old: card,
        next: { ...card, ties: card.ties?.filter((t) => t !== b.tie) },
      }),
    );
  };

  const line = (b: Bond) => {
    const a = layout.at.get(b.from)!;
    const z = layout.at.get(b.to)!;
    const d = Math.hypot(z.x - a.x, z.y - a.y) || 1;
    // Two bonds between the same people bend to different sides.
    const twins = shown.bonds.filter((o) => (o.from === b.from && o.to === b.to) || (o.from === b.to && o.to === b.from));
    const turn = b.from < b.to ? 1 : -1;
    const bend = (twins.indexOf(b) - (twins.length - 1) / 2) * 54 * turn;
    const nx = -(z.y - a.y) / d;
    const ny = (z.x - a.x) / d;
    const cx = (a.x + z.x) / 2 + nx * bend;
    const cy = (a.y + z.y) / 2 + ny * bend;
    const edge = (p: { x: number; y: number }, gap: number) => {
      const l = Math.hypot(cx - p.x, cy - p.y) || 1;
      return `${p.x + ((cx - p.x) / l) * gap} ${p.y + ((cy - p.y) / l) * gap}`;
    };
    return {
      path: `M ${edge(a, FACE / 2 + 3)} Q ${cx} ${cy} ${edge(z, FACE / 2 + (MUTUAL.has(b.kind) ? 3 : 9))}`,
      x: (a.x + z.x) / 4 + cx / 2,
      y: (a.y + z.y) / 4 + cy / 2,
    };
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 lg:flex-row">
      <div className="min-h-0 min-w-0 flex-1">
        <DragView
          key={String(everyone)}
          label="Relationships between the people in this story"
          width={layout.width}
          height={layout.height}
          focus={layout.you}
        >
          <svg
            width={layout.width}
            height={layout.height}
            aria-hidden="true"
            className="absolute inset-0"
            onClick={() => setChosen(null)}
          >
            <defs>
              {Object.entries(KINDS).map(([kind, { color }]) => (
                <marker
                  key={kind}
                  id={`arrow-${kind.replace(" ", "-")}`}
                  viewBox="0 0 10 10"
                  refX="6"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
                </marker>
              ))}
            </defs>
            {shown.people.map((p) => {
              const at = layout.at.get(p.card.name)!;
              return (
                <line
                  key={p.card.name}
                  x1={layout.you.x}
                  y1={layout.you.y}
                  x2={at.x}
                  y2={at.y}
                  stroke={MOODS[p.mood ?? "neutral"].color}
                  strokeWidth="1"
                  opacity={person ? (p === person ? 0.9 : 0.08) : 0.28}
                />
              );
            })}
            {shown.bonds.map((b, i) => (
              <path
                key={i}
                d={line(b).path}
                fill="none"
                stroke={KINDS[b.kind].color}
                strokeWidth="2.5"
                strokeDasharray={KINDS[b.kind].dash}
                markerEnd={MUTUAL.has(b.kind) ? undefined : `url(#arrow-${b.kind.replace(" ", "-")})`}
                opacity={person && !own.includes(b) ? 0.12 : 0.95}
              />
            ))}
          </svg>
          {shown.bonds.map((b, i) => {
            const { x, y } = line(b);
            return (
              <span
                key={i}
                style={{ left: x, top: y, color: KINDS[b.kind].color }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-[oklch(0.17_0.012_70)] px-1 text-xs ${
                  person && !own.includes(b) ? "opacity-10" : ""
                }`}
              >
                {KINDS[b.kind].label}
              </span>
            );
          })}
          <span
            style={{ left: layout.you.x, top: layout.you.y }}
            className="pointer-events-none absolute flex size-[4.5rem] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-gold-soft bg-background font-serif text-2xl text-gold-soft"
          >
            You
          </span>
          {shown.people.map(({ card, mood }) => {
            const at = layout.at.get(card.name)!;
            return (
              <button
                key={card.name}
                type="button"
                aria-pressed={card.name === chosen}
                onClick={() => setChosen((now) => (now === card.name ? null : card.name))}
                style={{ left: at.x, top: at.y - FACE / 2 }}
                className={`group absolute flex w-30 -translate-x-1/2 flex-col items-center ${faded(card.name) ? "opacity-30" : ""}`}
              >
                <Face
                  name={card.name}
                  portrait={faceOf(card.name)}
                  size={FACE}
                  mood={mood}
                  className={`group-hover:brightness-110 ${card.died ? "grayscale" : ""}`}
                />
                <span
                  className={`mt-1 line-clamp-2 rounded bg-[oklch(0.17_0.012_70)]/85 px-1 text-center font-serif text-base leading-tight ${
                    card.name === chosen ? "text-gold-soft" : "text-foreground"
                  }`}
                >
                  {card.name}
                  {card.died && " †"}
                </span>
              </button>
            );
          })}
        </DragView>
      </div>
      <section
        aria-label={person ? person.card.name : "About this web"}
        className="max-h-[45%] shrink-0 space-y-5 overflow-y-auto lg:max-h-none lg:w-80"
      >
        {person ? (
          <>
            <div className="flex items-center gap-4">
              <Face name={person.card.name} portrait={faceOf(person.card.name)} size={80} mood={person.mood} />
              <div className="min-w-0">
                <h3 className="break-words text-2xl font-medium leading-tight text-foreground">{person.card.name}</h3>
                {person.card.died && <p className="text-sm text-muted-foreground">Died {person.card.died}</p>}
              </div>
            </div>
            {person.card.who && <p className="font-serif text-lg leading-snug text-foreground">{person.card.who}</p>}
            <div>
              <h4 className="mb-1 font-sans text-sm text-muted-foreground">With you</h4>
              <ul className="space-y-1.5 text-sm leading-snug text-foreground">
                <li>{person.card.standing || "Nothing on record yet."}</li>
                {person.withYou.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="mb-1 font-sans text-sm text-muted-foreground">With others</h4>
              {own.length === 0 && <p className="text-sm text-foreground">Nothing on record yet.</p>}
              <ul className="space-y-2.5">
                {own.map((b, i) => (
                  <li key={i} className="text-sm leading-snug text-foreground">
                    <span style={{ color: KINDS[b.kind].color }}>
                      {b.kind === "family" ? `${b.from} and ${b.to}, family` : `${b.from} ${KINDS[b.kind].label} ${b.to}`}
                    </span>
                    {b.what && <span className="block text-muted-foreground">{b.what}</span>}
                    {b.tie && (
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => remove(b)}
                        className="text-[13px] text-gold-soft hover:text-gold hover:underline disabled:opacity-50"
                      >
                        Not true, remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            <p className="font-serif text-lg leading-snug text-foreground">
              Press someone to see what binds them. The closer to you, the warmer they feel about you.
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] text-foreground lg:grid-cols-1">
              {Object.values(KINDS).map((k) => (
                <li key={k.label} className="flex items-center gap-3">
                  <svg width="44" height="6" aria-hidden="true" className="shrink-0">
                    <line x1="0" y1="3" x2="44" y2="3" stroke={k.color} strokeWidth="2.5" strokeDasharray={k.dash} />
                  </svg>
                  {k.label}
                </li>
              ))}
              {Object.values(MOODS).map((m) => (
                <li key={m.label} className="flex items-center gap-3">
                  <span className="flex w-11 shrink-0 justify-center">
                    <span className="size-3.5 rounded-full border-[3px]" style={{ borderColor: m.color }} />
                  </span>
                  {m.label} (to you)
                </li>
              ))}
            </ul>
            {web.people.length > FEW && (
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} className="size-4 accent-[var(--gold)]" />
                Show all {web.people.length} people
              </label>
            )}
            {cards.length > 1 && !cards.some((c) => c.ties?.length) && (
              <div className="space-y-2">
                <p className="text-[13px] leading-snug text-muted-foreground">
                  Bonds between others are noted from now on, as they come up in the story. For people you met earlier, the
                  AI can look them up on their cards once. That costs about as much as one message.
                </p>
                <Button type="button" variant="outline" disabled={looking || locked} onClick={() => void look()} className="border-gold/60 text-gold">
                  {looking ? "Looking…" : "Look up earlier bonds"}
                </Button>
              </div>
            )}
            {note && (
              <p role="status" className="text-sm text-foreground">
                {note}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
