import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BigPicture } from "@/components/BigPicture";
import { PictureCropper } from "@/components/PictureCropper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { whyFailed } from "@/lib/ai-errors";
import { ALL_MOODS, FACE_MOODS } from "@/lib/feelings";
import { cutSheet, ownMood } from "@/lib/mood-sheet";
import { pastedPictures } from "@/lib/pasted";
import { paintMoods } from "@/lib/portrait.functions";
import type { Crop } from "@/lib/square";
import type { FaceMood, MoodPictures as Moods } from "@/lib/types";

interface Props {
  /** The normal picture, which the moods are painted from. */
  image: string;
  moods?: Moods;
  /** Children get no flirty picture. */
  child?: boolean;
  disabled?: boolean;
  /** True while the moods are painted. The normal picture should stay the same meanwhile. */
  onBusy: (busy: boolean) => void;
  onChange: (change: (moods: Moods) => Moods) => void;
}

/** The same face in other moods: painted together, or the player's own pictures. */
export function MoodPictures({
  image,
  moods = {},
  child = false,
  disabled = false,
  onBusy,
  onChange,
}: Props) {
  const [painting, setPainting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  /** A picture that is being moved and sized, and the mood it is for. */
  const [chosen, setChosen] = useState<{ mood: FaceMood; file: File } | null>(null);
  const picking = useRef<FaceMood>("happy");
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintMoods);

  const shown = ALL_MOODS.filter((m) => m !== "flirty" || !child);
  // The player's own pictures stay when the rest is painted.
  const toPaint = shown.filter((m) => moods[m]?.from !== "uploaded");
  const busy = disabled || painting;

  const paint = async () => {
    setPainting(true);
    onBusy(true);
    setMessage("");
    try {
      const sheet = await runPaint({ data: { face: image, flirty: !child } });
      const made = await cutSheet(sheet.image, image, toPaint);
      const missing = toPaint.filter((m) => !made[m]);
      onChange((now) => ({ ...now, ...made }));
      if (missing.length > 0)
        setMessage(
          `No clear face came out for: ${missing.map((m) => FACE_MOODS[m].toLowerCase()).join(", ")}. ${missing.some((m) => moods[m]) ? "Pictures from before stay. " : ""}You can add your own, or paint again.`,
        );
    } catch (e) {
      console.error("the moods could not be painted:", e);
      setMessage(whyFailed(e, "The moods could not be painted. Please try again."));
    } finally {
      setPainting(false);
      onBusy(false);
    }
  };

  const keep = async (mood: FaceMood, file: File, crop: Crop) => {
    setSaving(true);
    setMessage("");
    try {
      const picture = await ownMood(file, crop);
      onChange((now) => ({ ...now, [mood]: picture }));
      setChosen(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That picture could not be used.");
    } finally {
      setSaving(false);
    }
  };

  const remove = (mood: FaceMood) =>
    onChange((now) => {
      const { [mood]: _, ...rest } = now;
      return rest;
    });

  const pick = (mood: FaceMood) => {
    picking.current = mood;
    fileRef.current?.click();
  };

  return (
    <section aria-label="Moods" className="space-y-3 border-t border-border pt-4">
      <h3 className="font-serif text-xl font-medium text-foreground">Moods</h3>
      <ul className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-5">
        {shown.map((mood) => {
          const picture = moods[mood];
          const label = FACE_MOODS[mood];
          return (
            <li key={mood} className="min-w-0 text-center">
              {picture ? (
                <BigPicture
                  src={picture.image}
                  alt={label}
                  className="block aspect-square w-full rounded border border-gold/40"
                />
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => pick(mood)}
                  aria-label={`Choose a picture for ${label.toLowerCase()}`}
                  className="flex aspect-square w-full items-center justify-center rounded border border-dashed border-border text-2xl text-muted-foreground hover:border-gold hover:text-gold disabled:opacity-50"
                >
                  +
                </button>
              )}
              <span className="mt-1 block text-sm text-foreground">{label}</span>
              {picture && (
                <span className="flex flex-wrap justify-center gap-x-2 text-[13px] text-muted-foreground">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => pick(mood)}
                    aria-label={`Change ${label.toLowerCase()}`}
                    className="underline-offset-4 hover:text-gold hover:underline disabled:opacity-50"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(mood)}
                    aria-label={`Remove ${label.toLowerCase()}`}
                    className="underline-offset-4 hover:text-gold hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        The face changes with the story. A mood without a picture shows the normal one. Your own
        pictures are free. Painting makes all moods at once from the picture above, for about as
        much as three messages. Use only made-up faces, never a photo of a real person. A new normal
        picture clears the moods.
        {child && " There is no flirty one, because the card describes a child."}
      </p>
      {toPaint.length > 0 && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void paint()}
          className="border-gold/60 text-gold"
        >
          {painting
            ? "Painting the moods…"
            : toPaint.some((m) => moods[m])
              ? "Paint the moods again"
              : "Paint the moods"}
        </Button>
      )}
      {message && !chosen && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-label="Picture file for a mood"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          setMessage("");
          if (file) setChosen({ mood: picking.current, file });
        }}
      />
      {chosen && (
        <Dialog open onOpenChange={(open) => !open && setChosen(null)}>
          <DialogContent
            className="max-h-[92vh] max-w-lg overflow-y-auto"
            onPaste={(e) => {
              // Otherwise the window underneath takes it as a new normal picture.
              e.stopPropagation();
              const file = pastedPictures(e)[0];
              if (file) setChosen({ ...chosen, file });
            }}
          >
            <DialogTitle className="font-serif text-2xl font-medium">
              {FACE_MOODS[chosen.mood]}
            </DialogTitle>
            <DialogDescription>
              Put the face inside the box, about as large as in the normal picture.
            </DialogDescription>
            <PictureCropper
              file={chosen.file}
              disabled={saving}
              onDone={(crop) => void keep(chosen.mood, chosen.file, crop)}
              onCancel={() => setChosen(null)}
            />
            {message && (
              <p role="alert" className="text-sm text-destructive">
                {message}
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
