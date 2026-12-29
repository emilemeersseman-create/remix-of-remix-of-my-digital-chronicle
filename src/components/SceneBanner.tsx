import { useMemo } from "react";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { sceneOf } from "@/lib/scene";
import type { Campaign } from "@/lib/types";

/** Where and when the story is, over a drawn view of it. */
export function SceneBanner({
  campaign,
  children,
}: {
  campaign: Campaign;
  children?: React.ReactNode;
}) {
  const { setup, world, messages } = campaign;
  const scene = useMemo(() => sceneOf({ setup, world, messages }), [setup, world, messages]);
  return (
    <section
      aria-label="Place and time"
      className="relative h-[clamp(6rem,17vh,14rem)] shrink-0 overflow-hidden"
    >
      <SceneBackdrop
        place={scene.place}
        light={scene.light}
        weather={scene.weather}
        modern={scene.modern}
      />
      <div className="absolute inset-x-0 bottom-2 flex items-end justify-between gap-4 px-4 sm:px-6">
        {(scene.where || scene.when) && (
          <div className="min-w-0 rounded bg-background/90 px-3.5 py-2">
            <div className="line-clamp-2 font-serif text-xl leading-tight text-foreground sm:text-2xl">
              {scene.where || "Somewhere"}
            </div>
            {scene.when && (
              <div className="mt-0.5 line-clamp-1 text-sm text-gold-soft">{scene.when}</div>
            )}
          </div>
        )}
        {children && (
          <div className="ml-auto shrink-0 rounded-full bg-background/90 p-1.5">{children}</div>
        )}
      </div>
    </section>
  );
}
