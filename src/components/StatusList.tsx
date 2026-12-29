import { useMemo } from "react";
import { statusNow } from "@/lib/status";
import type { ChatMessage } from "@/lib/types";

interface Props {
  messages: ChatMessage[];
  className?: string;
}

/** The ledger from the newest reply, kept in view beside the story. */
export function StatusList({ messages, className = "" }: Props) {
  const status = useMemo(() => statusNow(messages), [messages]);
  return (
    <section aria-label="Ledger" className={className}>
      <h2 className="mb-3 font-serif text-xl leading-tight text-gold-soft">Ledger</h2>
      {status.length === 0 ? (
        <p className="text-sm text-muted-foreground">It fills in with the first reply.</p>
      ) : (
        <dl className="space-y-3">
          {status.map(({ label, value }, i) => (
            <div key={`${i}-${label}`} className="border-b border-border/50 pb-3 last:border-0">
              <dt className="text-[13px] text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-line break-words font-serif text-lg leading-snug text-foreground">
                {value || "—"}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
