import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Face } from "@/components/Face";
import { PictureCropper } from "@/components/PictureCropper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { whyFailed } from "@/lib/ai-errors";
import { pastedPictures } from "@/lib/pasted";
import { paintPortrait } from "@/lib/portrait.functions";
import { personForPainter, portraitFrom, portraitOf, withPortrait } from "@/lib/portraits";
import type { Crop } from "@/lib/square";
import type { Campaign, Portrait } from "@/lib/types";

interface Props {
  campaign: Campaign;
  /** Whose portrait this is. */
  name: string;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onClose: () => void;
}

/** See someone's face up close, choose a picture for it, or have one painted. */
export function PortraitDialog({ campaign, name, onChange, onClose }: Props) {
  const [painting, setPainting] = useState(false);
  /** A picture that is being moved and sized. */
  const [chosen, setChosen] = useState<File | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintPortrait);
  const portrait = portraitOf(campaign, name);

  const give = (p: Portrait | null) => onChange((c) => withPortrait(c, name, p));

  const choose = (file?: File) => {
    if (!file || painting) return;
    setError("");
    setChosen(file);
  };

  const keep = async (file: File, crop: Crop) => {
    try {
      give(await portraitFrom(file, "uploaded", crop));
      setChosen(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That picture could not be used.");
    }
  };

  const paint = async () => {
    setPainting(true);
    setError("");
    try {
      const { image } = await runPaint({
        data: { person: personForPainter(campaign, name).slice(0, 4000) },
      });
      give(await portraitFrom(image, "painted"));
    } catch (e) {
      console.error("the portrait could not be painted:", e);
      setError(whyFailed(e, "The portrait could not be painted. Please try again."));
    } finally {
      setPainting(false);
    }
  };

  if (chosen)
    return (
      <Dialog open onOpenChange={(open) => !open && setChosen(null)}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogTitle className="font-serif text-2xl font-medium">{name}</DialogTitle>
          <DialogDescription>Put the face inside the box.</DialogDescription>
          <PictureCropper
            file={chosen}
            onDone={(crop) => void keep(chosen, crop)}
            onCancel={() => setChosen(null)}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md" onPaste={(e) => choose(pastedPictures(e)[0])}>
        <DialogTitle className="font-serif text-2xl font-medium">{name}</DialogTitle>
        <div className="flex justify-center py-2">
          {portrait ? (
            <img
              src={portrait.image}
              alt={`Portrait of ${name}`}
              className="aspect-square w-full max-w-72 rounded border border-gold/40 object-cover"
            />
          ) : (
            <Face name={name} size={160} />
          )}
        </div>
        <DialogDescription>
          Your own picture is free, and you can also paste one here. A painted portrait looks like a
          photograph, follows this person's card and costs about as much as two messages.
        </DialogDescription>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          aria-label="Picture file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            choose(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={painting}
            onClick={() => fileRef.current?.click()}
            className="border-gold/60 text-gold"
          >
            Choose a picture
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={painting}
            onClick={() => void paint()}
            className="border-gold/60 text-gold"
          >
            {painting
              ? "Painting…"
              : portrait?.from === "painted"
                ? "Paint again"
                : "Paint a portrait"}
          </Button>
          {portrait && (
            <Button
              type="button"
              variant="ghost"
              disabled={painting}
              onClick={() => give(null)}
              className="text-muted-foreground"
            >
              Remove
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
