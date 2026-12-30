import { memo, useMemo, useState } from "react";
import { Face } from "@/components/Face";
import { PortraitDialog } from "@/components/PortraitDialog";
import { namedCard } from "@/lib/characters";
import { facesNow } from "@/lib/feelings";
import { MOODS, moodOf } from "@/lib/mood";
import { useNarrator } from "@/lib/narrator";
import { presentNow } from "@/lib/witnesses";
import type { Campaign } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
}

/** Who is in the scene, with their faces. Pressing someone opens their portrait. */
export const SceneStrip = memo(function SceneStrip({ campaign, onChange }: Props) {
  const speaker = useNarrator((s) => s.speaker);
  const feeling = useNarrator((s) => s.feeling);
  const faceOf = useMemo(() => facesNow(campaign), [campaign]);
  const [open, setOpen] = useState<string | null>(null);
  const cards = campaign.world.characters;
  const people = [
    ...new Map(
      (presentNow(campaign.messages) ?? []).map((n) => {
        const card = namedCard(cards, n);
        return [card?.name ?? n, card] as const;
      }),
    ),
  ];
  if (people.length === 0) return null;
  return (
    <section
      aria-label="In this scene"
      className="flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-border py-3"
    >
      <h2 className="font-sans text-sm text-muted-foreground">In this scene</h2>
      {people.map(([name, card]) => (
        <button
          key={name}
          type="button"
          onClick={() => setOpen(name)}
          title={
            card?.standing
              ? `${name}: ${card.standing} (${MOODS[moodOf(card.standing) ?? "neutral"].label})` : `Choose or paint a face for ${name}`
          }
          className="group flex min-w-0 max-w-64 items-center gap-3 rounded text-left"
        >
          <Face
            name={name}
            portrait={faceOf(name, speaker === name ? feeling : null)}
            size={56}
            mood={moodOf(card?.standing)}
            speaking={speaker === name}
            className="group-hover:brightness-110"
          />
          <span className="min-w-0">
            <span className="block truncate font-serif text-lg leading-tight text-foreground group-hover:text-gold-soft">
              {name}
            </span>
            {card?.standing && (
              <span className="block truncate text-[13px] text-muted-foreground">
                {card.standing}
              </span>
            )}
          </span>
        </button>
      ))}
      {open && (
        <PortraitDialog
          campaign={campaign}
          name={open}
          onChange={onChange}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
});
