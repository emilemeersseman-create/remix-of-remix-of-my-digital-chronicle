import type { Campaign, Character } from "@/lib/types";

export function LedgerPanel({ campaign }: { campaign: Campaign }) {
  const { world } = campaign;
  return (
    <aside className="flex h-full flex-col gap-6 overflow-y-auto border-l border-border bg-card/40 p-6">
      <div>
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">In-world date</div>
        <div className="mt-1 font-serif text-xl text-gold-soft">{world.currentDate || "—"}</div>
        <div className="font-serif text-sm italic text-muted-foreground">{world.location || "Location unknown"}</div>
      </div>

      <Section title="Income" items={world.incomeStreams} empty="No income streams." />
      <Section title="Expenses" items={world.expenses} empty="No recurring expenses." />

      <div className="rounded border border-gold/30 bg-background/60 p-4 shadow-gold">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Net worth</div>
        <div className="mt-1 font-serif text-3xl text-gold">{world.netWorth || "Unknown"}</div>
        {world.currency && <div className="text-xs text-muted-foreground">in {world.currency}</div>}
      </div>

      <Section title="Assets" items={world.assets} empty="No assets recorded." />
      <Section title="Liabilities" items={world.liabilities} empty="No debts." />
      <div>
        <Heading>Characters</Heading>
        {world.characters.length === 0 ? (
          <div className="text-xs italic text-muted-foreground">No one recorded yet.</div>
        ) : (
          <ul className="space-y-1.5">
            {[...world.characters].reverse().map((c) => (
              <li key={c.name} className="border-b border-border/50 pb-1.5">
                <CharacterCard character={c} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <Section title="Families and factions" items={world.relationships} empty="No standing recorded." />

      {world.generations.length > 0 && (
        <div>
          <Heading>Lineage</Heading>
          <ul className="space-y-1.5">
            {world.generations.map((g, i) => (
              <li key={i} className="border-l-2 border-gold/40 pl-3 font-serif text-sm text-foreground/85">
                <div className="text-foreground">
                  {g.name}{" "}
                  <span className="text-xs italic text-muted-foreground">
                    ({g.bornYear}{g.diedYear ? `–${g.diedYear}` : "–present"}) · {g.relation}
                  </span>
                </div>
                <div className="text-xs italic text-muted-foreground">{g.notes}</div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {world.keyFacts.length > 0 && (
        <div>
          <Heading>Key Facts</Heading>
          <ul className="space-y-1.5">
            {world.keyFacts.map((f, i) => (
              <li key={i} className="border-l-2 border-gold/40 pl-3 font-serif text-sm italic text-foreground/85">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      {world.chronicle.length > 0 && (
        <div>
          <Heading>Chronicle</Heading>
          <ul className="space-y-1.5">
            {world.chronicle.map((e, i) => (
              <li key={i} className="border-l-2 border-gold/20 pl-3 font-serif text-xs text-foreground/75">
                {e}
              </li>
            ))}
          </ul>
        </div>
      )}

      {campaign.summary && (
        <div>
          <Heading>Summary</Heading>
          <p className="whitespace-pre-wrap font-serif text-sm leading-relaxed text-foreground/80">
            {campaign.summary}
          </p>
        </div>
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

function Heading({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-xs uppercase tracking-[0.3em] text-gold/80">{children}</div>;
}

function Section({ title, items, empty }: { title: string; items: Campaign["world"]["assets"]; empty: string }) {
  return (
    <div>
      <Heading>{title}</Heading>
      {items.length === 0 ? (
        <div className="text-xs italic text-muted-foreground">{empty}</div>
      ) : (
        <ul className="space-y-1.5">
          {items.map((it, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 border-b border-border/50 pb-1.5">
              <span className="font-serif text-sm text-foreground">{it.label}</span>
              <span className="font-mono text-xs text-gold-soft">{it.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
