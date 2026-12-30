import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Maximize } from "lucide-react";
import { BigPicture } from "@/components/BigPicture";
import { SceneBackdrop, SceneWeather } from "@/components/SceneBackdrop";
import { SoundOfPlace } from "@/components/SoundMenu";
import { ThemeMusic } from "@/components/ThemeMusic";
import { whyFailed } from "@/lib/ai-errors";
import { fillScreen } from "@/lib/film";
import { bandOf, lightFilter, paintedPlace, placeForPainter, withPlace } from "@/lib/places";
import { paintPlace } from "@/lib/portrait.functions";
import { sceneOf } from "@/lib/scene";
import type { Campaign } from "@/lib/types";

const BUTTON =
  "rounded bg-background/85 px-3 py-1.5 text-[13px] text-gold-soft hover:bg-background hover:text-gold disabled:opacity-60";

/** Where and when the story is, over a drawn view of it, or a painted one if the player had it made. */
export function SceneBanner({
  campaign,
  onChange,
  onFilm,
  children,
}: {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  /** Show the story full screen, as a film. */
  onFilm: () => void;
  children?: React.ReactNode;
}) {
  const { setup, world, messages } = campaign;
  const scene = useMemo(() => sceneOf({ setup, world, messages }), [setup, world, messages]);
  const painted = paintedPlace(campaign, scene.where);
  const shown = campaign.drawnPlaces ? undefined : painted;
  const runPaint = useServerFn(paintPlace);
  const [painting, setPainting] = useState(false);
  const [error, setError] = useState("");

  const paint = async () => {
    setPainting(true);
    setError("");
    try {
      const { image } = await runPaint({ data: { place: placeForPainter(campaign, scene) } });
      const band = await bandOf(image);
      onChange((c) => withPlace(c, scene.where, { image: band, light: scene.light }));
    } catch (e) {
      console.error("the place could not be painted:", e);
      setError(whyFailed(e, "This place could not be painted. Please try again."));
    } finally {
      setPainting(false);
    }
  };

  return (
    <section
      aria-label="Place and time"
      className="relative h-[clamp(6rem,17vh,14rem)] shrink-0 overflow-hidden"
    >
      {shown ? (
        <>
          <img
            src={shown.image}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ filter: lightFilter(shown.light, scene.light) }}
          />
          {scene.place !== "indoors" && <SceneWeather weather={scene.weather} />}
          <div className="absolute inset-0 bg-linear-to-b from-transparent from-70% to-background" />
          <BigPicture src={shown.image} alt={scene.where} className="absolute inset-0 h-full w-full">
            <span />
          </BigPicture>
        </>
      ) : (
        <SceneBackdrop
          place={scene.place}
          light={scene.light}
          weather={scene.weather}
          modern={scene.modern}
        />
      )}
      <SoundOfPlace scene={scene} />
      <ThemeMusic key={campaign.id} campaign={campaign} />
      <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-2 sm:right-5">
        {error && (
          <p role="alert" className="rounded bg-background/90 px-3 py-1.5 text-[13px] text-destructive">
            {error}
          </p>
        )}
        {painted && (
          <button
            type="button"
            className={BUTTON}
            onClick={() => onChange((c) => ({ ...c, drawnPlaces: !c.drawnPlaces || undefined }))}
          >
            {shown ? "Drawn view" : "Painted view"}
          </button>
        )}
        {scene.where && messages.length > 0 && (
          <button
            type="button"
            className={BUTTON}
            disabled={painting}
            onClick={() => void paint()}
            title="A lifelike view of this place, kept for when you return. Costs about as much as two or three messages"
          >
            {painting ? "Painting…" : painted ? "Paint again" : "Paint this place"}
          </button>
        )}
        {messages.length > 0 && (
          <button
            type="button"
            className={`${BUTTON} px-2`}
            onClick={() => {
              fillScreen();
              onFilm();
            }}
            aria-label="Full-screen story"
            title="Full-screen story: only the picture, the voice and subtitles"
          >
            <Maximize className="size-4" />
          </button>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-end justify-between gap-4 px-4 sm:px-6">
        {(scene.where || scene.when) && (
          <div className="pointer-events-auto min-w-0 rounded bg-background/90 px-3.5 py-2">
            <div className="line-clamp-2 font-serif text-xl leading-tight text-foreground sm:text-2xl">
              {scene.where || "Somewhere"}
            </div>
            {scene.when && (
              <div className="mt-0.5 line-clamp-1 text-sm text-gold-soft">{scene.when}</div>
            )}
          </div>
        )}
        {children && (
          <div className="pointer-events-auto ml-auto shrink-0 rounded-full bg-background/90 p-1.5">{children}</div>
        )}
      </div>
    </section>
  );
}
