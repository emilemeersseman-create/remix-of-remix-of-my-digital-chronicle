import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { NarratorPicture } from "@/components/NarratorFigure";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { whyFailed } from "@/lib/ai-errors";
import { narrator, useNarrator } from "@/lib/narrator";
import { setNarratorFace, useNarratorFace, type NarratorFace } from "@/lib/narrator-face";
import { findMouth, paintNarrator } from "@/lib/portrait.functions";
import { squarePicture } from "@/lib/square";
import type { Mouth } from "@/lib/talking-photo";

const SIZE = 768;
/** Where the lips usually are in a portrait like this. Used when the AI could not find them. */
const USUAL: Mouth = { x: 0.5, y: 0.6, width: 0.15 };
const SAMPLE =
  "Come closer. The night is young, and the city has so many secrets... Shall we begin?";

/** Choose the narrator's face: have one painted, use a picture, or keep the drawing. */
export function NarratorFaceDialog({ onClose }: { onClose: () => void }) {
  const face = useNarratorFace();
  const speaking = useNarrator((s) => s.speakingId !== null);
  const [look, setLook] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintNarrator);
  const runFind = useServerFn(findMouth);

  const wear = (next: NarratorFace) =>
    setNarratorFace(next).catch((e) => {
      console.error("the narrator's face was not kept:", e);
      setError("This browser could not keep that face, so it is gone when you close the page.");
    });

  const paint = async () => {
    setWorking(true);
    setError("");
    try {
      const painted = await runPaint({ data: { look } });
      const image = await squarePicture(painted.image, SIZE);
      const mouth = await runFind({ data: { image } })
        .then((r) => r.mouth)
        .catch((e) => {
          console.error("the lips were not found:", e);
          return null;
        });
      await wear({ kind: "painted", image, mouth: mouth ?? USUAL });
      setPlacing(!mouth);
    } catch (e) {
      console.error("the narrator could not be painted:", e);
      setError(whyFailed(e, "The narrator could not be painted. Please try again."));
    } finally {
      setWorking(false);
    }
  };

  const choose = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      await wear({ kind: "photo", image: await squarePicture(file, SIZE) });
      setPlacing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That picture could not be used.");
    }
  };

  const mouth = face.kind === "painted" ? face.mouth : null;
  const move = (change: Partial<Mouth>) =>
    face.kind === "painted" && void wear({ ...face, mouth: { ...face.mouth, ...change } });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogTitle className="font-serif text-2xl font-medium">The narrator's face</DialogTitle>
        <div className="relative mx-auto size-64 overflow-hidden rounded border border-gold/40">
          <NarratorPicture face={face} />
          {placing && mouth && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-0.5 -translate-x-1/2 bg-gold-soft shadow-[0_0_0_1px_rgba(0,0,0,0.7)]"
              style={{
                left: `${mouth.x * 100}%`,
                top: `${mouth.y * 100}%`,
                width: `${mouth.width * 100}%`,
              }}
            />
          )}
        </div>

        {mouth && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => (speaking ? narrator.stop() : void narrator.play("sample", SAMPLE))}
              >
                {speaking ? "Stop" : "Hear and see her"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                aria-pressed={placing}
                onClick={() => setPlacing((p) => !p)}
              >
                {placing ? "Done" : "Lips in the wrong place?"}
              </Button>
            </div>
            {placing && (
              <div className="space-y-2 rounded border border-border p-3 text-sm">
                <p className="text-muted-foreground">
                  Put the gold line between her lips, from corner to corner.
                </p>
                {(
                  [
                    ["x", "Left to right", 0.2, 0.8],
                    ["y", "Up and down", 0.25, 0.9],
                    ["width", "Width", 0.06, 0.35],
                  ] as const
                ).map(([key, label, min, max]) => (
                  <label key={key} className="flex items-center gap-3">
                    <span className="w-28 shrink-0">{label}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={0.002}
                      value={mouth[key]}
                      onChange={(e) => move({ [key]: Number(e.target.value) })}
                      className="min-w-0 flex-1 accent-[var(--gold)]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogDescription>
          A painted face looks like a photograph, is made up, and costs about as much as two or
          three messages, once. Her lips move while she reads. A picture you choose is free, but
          stays still: the app doesn't move the lips of someone who may be real.
        </DialogDescription>

        <div className="space-y-2">
          <label htmlFor="narrator-look" className="text-sm text-foreground">
            How should she look? You can leave this empty.
          </label>
          <input
            id="narrator-look"
            value={look}
            maxLength={400}
            onChange={(e) => setLook(e.target.value)}
            placeholder="Dark curls, green eyes, a black velvet dress"
            className="w-full rounded border border-border bg-input px-3 py-2 font-serif text-base text-foreground placeholder:text-muted-foreground focus:border-gold focus:outline-none"
          />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          aria-label="Picture file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void choose(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => void paint()}
            className="border-gold/60 text-gold"
          >
            {working
              ? "Painting her…"
              : face.kind === "painted"
                ? "Paint a new face"
                : "Paint a lifelike face"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => fileRef.current?.click()}
            className="border-gold/60 text-gold"
          >
            Choose a picture
          </Button>
          {face.kind !== "drawn" && (
            <Button
              type="button"
              variant="ghost"
              disabled={working}
              onClick={() => {
                setPlacing(false);
                void wear({ kind: "drawn" });
              }}
              className="text-muted-foreground"
            >
              Back to the drawing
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
