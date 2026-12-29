import { useState } from "react";
import { DrawnNarrator } from "@/components/DrawnNarrator";
import { NarratorFaceDialog } from "@/components/NarratorFaceDialog";
import { TalkingPhoto } from "@/components/TalkingPhoto";
import { narrator, useNarrator } from "@/lib/narrator";
import { useNarratorFace, type NarratorFace } from "@/lib/narrator-face";

/** The narrator's picture in candlelight. */
export function NarratorPicture({ face }: { face: NarratorFace }) {
  const speaking = useNarrator((s) => s.speakingId !== null);
  return (
    <div
      className={`narrator-light relative h-full w-full overflow-hidden ${speaking ? "is-speaking" : ""}`}
    >
      <div className="narrator-breath h-full w-full">
        {face.kind === "drawn" ? (
          <DrawnNarrator />
        ) : face.kind === "painted" ? (
          <TalkingPhoto image={face.image} mouth={face.mouth} />
        ) : (
          <img src={face.image} alt="" className="block h-full w-full object-cover" />
        )}
      </div>
    </div>
  );
}

interface Props {
  /** The newest reply, which the button reads. */
  latest?: { id: string; text: string };
  /** A small picture in one row, for when there is little room. */
  compact: boolean;
}

/** The narrator beside the story, with a button to have the newest reply read. */
export function NarratorFigure({ latest, compact }: Props) {
  const face = useNarratorFace();
  const speaking = useNarrator((s) => s.speakingId !== null);
  const [choosing, setChoosing] = useState(false);

  const button = (
    <button
      type="button"
      disabled={!speaking && !latest}
      onClick={() =>
        speaking ? narrator.stop() : latest && void narrator.play(latest.id, latest.text)
      }
      className="min-h-10 whitespace-nowrap rounded border border-gold px-4 text-sm text-gold hover:bg-gold/10 disabled:opacity-50"
    >
      {speaking ? "Stop reading" : "Read aloud"}
    </button>
  );
  const change = (
    <button
      type="button"
      onClick={() => setChoosing(true)}
      className="text-sm text-muted-foreground underline-offset-4 hover:text-gold hover:underline"
    >
      Change her face
    </button>
  );

  return (
    <section
      aria-label="Narrator"
      className={compact ? "flex items-center gap-3" : "flex flex-col gap-3"}
    >
      <div
        className={
          compact
            ? "size-14 shrink-0 overflow-hidden rounded-full border-2 border-gold/60"
            : "h-[min(21rem,42vh)] overflow-hidden rounded border border-border"
        }
      >
        <NarratorPicture face={face} />
      </div>
      {compact ? (
        button
      ) : (
        <div className="flex items-center justify-between gap-3">
          {change}
          {button}
        </div>
      )}
      {choosing && <NarratorFaceDialog onClose={() => setChoosing(false)} />}
    </section>
  );
}
