import { useState } from "react";
import { Face } from "@/components/Face";
import { PortraitDialog } from "@/components/PortraitDialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { lineOf } from "@/lib/family";
import { portraitOf } from "@/lib/portraits";
import type { Campaign } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onClose: () => void;
}

/** Everyone the player has been in this chronicle, oldest first. */
export function FamilyLine({ campaign, onChange, onClose }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const line = lineOf(campaign);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogTitle className="font-serif text-3xl font-medium">Your family line</DialogTitle>
        <DialogDescription>
          {line.length > 0
            ? "Everyone you have played, oldest first. Press a face to choose or paint a portrait."
            : "Nobody is recorded yet. Your character appears here once the story has written them down, and an heir joins when you go on as someone new."}
        </DialogDescription>
        {line.length > 0 && (
          <ol className="flex flex-wrap gap-y-8 py-4">
            {line.map((g, i) => (
              <li key={g.name} className="relative w-1/2 px-3 text-center sm:w-1/3 md:w-1/4">
                {i > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-[3.25rem] h-0.5 w-[calc(50%-3.5rem)] bg-gold/40"
                  />
                )}
                {i < line.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-[3.25rem] h-0.5 w-[calc(50%-3.5rem)] bg-gold/40"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setOpen(g.name)}
                  aria-label={`Portrait of ${g.name}`}
                  className="mx-auto block rounded-full"
                >
                  <Face
                    name={g.name}
                    portrait={portraitOf(campaign, g.name)}
                    size={104}
                    className={g.now ? "border-gold" : "hover:border-gold"}
                  />
                </button>
                <div
                  className={`mt-3 font-serif text-xl leading-tight ${g.now ? "text-gold-soft" : "text-foreground"}`}
                >
                  {g.name}
                </div>
                <div className="mt-1 text-[13px] text-muted-foreground">{g.years}</div>
                {g.relation && (
                  <div className="text-[13px] text-muted-foreground">{g.relation}</div>
                )}
                {g.now && <div className="mt-1 text-[13px] text-gold">You, now</div>}
                {g.notes && (
                  <p className="mt-2 font-serif text-base leading-snug text-foreground">
                    {g.notes}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
        {open && (
          <PortraitDialog
            campaign={campaign}
            name={open}
            onChange={onChange}
            onClose={() => setOpen(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
