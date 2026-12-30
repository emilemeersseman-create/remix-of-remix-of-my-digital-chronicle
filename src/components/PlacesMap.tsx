import { useMemo, useState } from "react";
import { Anchor, Building2, House, MapPin, Mountain, Sun, Trees, Waves, Wheat, type LucideIcon } from "lucide-react";
import { BigPicture } from "@/components/BigPicture";
import { DragView } from "@/components/DragView";
import { Face } from "@/components/Face";
import { usePainting } from "@/lib/album";
import { atlasOf, type Spot, type Town } from "@/lib/atlas";
import { namedCard } from "@/lib/characters";
import { facesNow } from "@/lib/feelings";
import { MOODS, moodOf } from "@/lib/mood";
import { recordAt } from "@/lib/paintings";
import { paintedPlace } from "@/lib/places";
import type { Place } from "@/lib/scene";
import type { Campaign, Painting } from "@/lib/types";

const ICONS: Record<Place, LucideIcon> = {
  town: Building2,
  city: Building2,
  harbour: Anchor,
  sea: Waves,
  country: Wheat,
  forest: Trees,
  mountains: Mountain,
  desert: Sun,
  indoors: House,
};

/** The uneven outline of a town's land. The same name always gives the same outline. */
function coast({ id, x, y, rx, ry }: Town): string {
  let seed = [...id].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 11);
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const n = 14;
  const points = Array.from({ length: n }, (_, i) => {
    const angle = (i / n) * 2 * Math.PI;
    const far = 0.95 + next() * 0.17;
    return [x + Math.cos(angle) * rx * far, y + Math.sin(angle) * ry * far];
  });
  const mid = (a: number[], b: number[]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  return `M ${mid(points[n - 1], points[0])} ${points
    .map((p, i) => `Q ${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, points[(i + 1) % n])}`)
    .join(" ")} Z`;
}

/** A way between two places, slightly bent. */
function road(a: Spot, b: Spot): string {
  const bend = 0.12;
  const x = (a.x + b.x) / 2 - (b.y - a.y) * bend;
  const y = (a.y + b.y) / 2 + (b.x - a.x) * bend;
  return `M ${a.x} ${a.y} Q ${x} ${y} ${b.x} ${b.y}`;
}

function SmallPainting({ painting }: { painting: Painting }) {
  const url = usePainting(painting);
  return url ? (
    <BigPicture src={url} alt={painting.where} className="block aspect-square w-full rounded border border-gold/30" />
  ) : null;
}

interface Props {
  campaign: Campaign;
  onGoTo: (messageId: string) => void;
}

/** Everywhere the story has been. Pressing a place shows who was met there. */
export function PlacesMap({ campaign, onGoTo }: Props) {
  const atlas = useMemo(() => atlasOf(campaign), [campaign]);
  const faceOf = useMemo(() => facesNow(campaign), [campaign]);
  const [chosen, setChosen] = useState(atlas.here);
  const spots = new Map(atlas.spots.map((s) => [s.id, s]));
  const here = spots.get(atlas.here ?? "");
  const spot = spots.get(chosen ?? "");
  if (!here)
    return (
      <p className="max-w-prose font-serif text-lg text-muted-foreground">
        The map is still empty. The first place appears once the story has begun.
      </p>
    );

  const town = atlas.towns.find((t) => t.id === spot?.town);
  const cards = campaign.world.characters;
  const dateOf = (index: number) => recordAt(campaign, index).currentDate;
  const visited = new Set(spot?.visits.map((i) => campaign.messages[i]?.id));
  const pictures = (campaign.paintings ?? []).filter((p) => visited.has(p.messageId));
  const view = spot && paintedPlace(campaign, spot.name);

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 lg:flex-row">
      <div className="min-h-0 min-w-0 flex-1">
        <DragView label="Map of the places in this story" width={atlas.width} height={atlas.height} focus={here}>
          <svg width={atlas.width} height={atlas.height} aria-hidden="true" className="absolute inset-0">
            {atlas.towns.map((t) => (
              <g key={t.id}>
                <path d={coast(t)} fill="oklch(0.25 0.022 75)" stroke="oklch(0.5 0.06 78)" strokeWidth="1.5" />
                <path
                  d={coast({ ...t, rx: t.rx + 11, ry: t.ry + 11 })}
                  fill="none"
                  stroke="oklch(0.5 0.06 78 / 0.3)"
                  strokeWidth="1"
                />
              </g>
            ))}
            {atlas.roads.map(({ from, to }) => (
              <path
                key={`${from}>${to}`}
                d={road(spots.get(from)!, spots.get(to)!)}
                fill="none"
                stroke="oklch(0.78 0.13 78 / 0.55)"
                strokeWidth="2"
                strokeDasharray="2 7"
                strokeLinecap="round"
              />
            ))}
          </svg>
          {atlas.towns.map(
            (t) =>
              t.name && (
                <div
                  key={t.id}
                  style={{ left: t.x, top: t.y - t.ry - 30 }}
                  className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap bg-[oklch(0.17_0.012_70)] px-2 font-serif text-2xl leading-none text-gold-soft"
                >
                  {t.name}
                </div>
              ),
          )}
          {atlas.spots.map((s) => {
            const Icon = ICONS[s.kind];
            const painted = paintedPlace(campaign, s.name);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setChosen(s.id)}
                aria-pressed={s.id === chosen}
                style={{ left: s.x, top: s.y - 24 }}
                className="group absolute flex w-32 -translate-x-1/2 flex-col items-center"
              >
                <span
                  className={`flex size-12 items-center justify-center overflow-hidden rounded-full border-2 bg-background ${
                    s.id === chosen ? "border-gold-soft" : "border-gold/50 group-hover:border-gold"
                  } ${s.id === atlas.here ? "outline-2 outline-offset-4 outline-gold" : ""}`}
                >
                  {painted ? (
                    <img src={painted.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Icon aria-hidden="true" className="size-5 text-gold-soft" />
                  )}
                </span>
                <span
                  className={`mt-1.5 line-clamp-2 rounded bg-[oklch(0.25_0.022_75)]/85 px-1 text-center text-[13px] leading-tight ${
                    s.id === chosen ? "text-gold-soft" : "text-foreground"
                  }`}
                >
                  {s.name}
                </span>
              </button>
            );
          })}
        </DragView>
      </div>
      {spot && (
        <section aria-label={spot.name} className="max-h-[45%] shrink-0 space-y-5 overflow-y-auto lg:max-h-none lg:w-80">
          {view && (
            <BigPicture src={view.image} alt={spot.name} className="block aspect-[25/9] w-full rounded border border-gold/30" />
          )}
          <div>
            <h3 className="break-words text-2xl font-medium leading-tight text-foreground">{spot.name}</h3>
            {town?.name && town.name !== spot.name && <p className="text-sm text-muted-foreground">{town.name}</p>}
            {spot.id === atlas.here && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-gold-soft">
                <MapPin aria-hidden="true" className="size-4" /> You are here
              </p>
            )}
            <p className="mt-2 text-sm text-muted-foreground">
              {spot.visits.length === 1 ? "One scene" : `${spot.visits.length} scenes`}
              {dateOf(spot.visits.at(-1)!) && `, last on ${dateOf(spot.visits.at(-1)!)}`}
            </p>
            <button
              type="button"
              onClick={() => onGoTo(campaign.messages[spot.visits.at(-1)!].id)}
              className="mt-1 text-[13px] text-gold-soft hover:text-gold hover:underline"
            >
              Go to the last scene here
            </button>
          </div>
          <div>
            <h4 className="mb-2 font-sans text-sm text-muted-foreground">
              {spot.people.length > 0 ? "People you met here" : "Nobody on record here"}
            </h4>
            <ul className="space-y-3">
              {spot.people.map((name) => {
                const card = namedCard(cards, name);
                const mood = moodOf(card?.standing);
                return (
                  <li key={name} className="flex items-center gap-3">
                    <Face name={name} portrait={faceOf(name)} size={44} mood={mood} />
                    <span className="min-w-0">
                      <span className="block break-words font-serif text-lg leading-tight text-foreground">{name}</span>
                      <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                        {card?.standing || card?.who || (mood && MOODS[mood].label)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          {pictures.length > 0 && (
            <div>
              <h4 className="mb-2 font-sans text-sm text-muted-foreground">Painted here</h4>
              <div className="grid grid-cols-2 gap-3">
                {pictures.map((p) => (
                  <SmallPainting key={p.id} painting={p} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
