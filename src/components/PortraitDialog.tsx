import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Face } from "@/components/Face";
import { PictureCropper } from "@/components/PictureCropper";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { whyFailed } from "@/lib/ai-errors";
import { fullName, withVoice } from "@/lib/cast";
import { moodOf, MOODS } from "@/lib/mood";
import { namedCard } from "@/lib/characters";
import { narrator, useNarrator } from "@/lib/narrator";
import { pastedPictures } from "@/lib/pasted";
import { languageOf, voiceLabel, voicesOf } from "@/lib/speech";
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

const SAMPLES = {
  en: "You again. Sit down, and tell me what you want this time.",
  nl: "Jij weer. Ga zitten, en vertel me wat je deze keer wilt.",
};

/** See someone's face up close, choose a picture for it, or have one painted. */
export function PortraitDialog({ campaign, name, onChange, onClose }: Props) {
  const [painting, setPainting] = useState(false);
  /** A picture that is being moved and sized. */
  const [chosen, setChosen] = useState<File | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintPortrait);
  const portrait = portraitOf(campaign, name);

  const standing = namedCard(campaign.world.characters, name)?.standing;
  const mood = moodOf(standing);
  const voices = useNarrator((s) => s.voices);
  const language = languageOf(campaign.messages.at(-1)?.content ?? "");
  const key = fullName(campaign, name).toLowerCase();
  const chooseVoice = (voice: string) => {
    onChange((c) => withVoice(c, key, voice || null));
    if (voice) narrator.sample(voice, SAMPLES[language]);
  };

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
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto" onPaste={(e) => choose(pastedPictures(e)[0])}>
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
        {mood && (
          <p className="flex items-start gap-2 text-sm text-foreground">
            <span
              aria-hidden="true"
              className="mt-1 size-3 shrink-0 rounded-full"
              style={{ backgroundColor: MOODS[mood].color }}
            />
            <span>
              {MOODS[mood].label}: {standing}
            </span>
          </p>
        )}
        <label className="block space-y-1.5 text-sm text-foreground">
          <span>Voice in the story</span>
          <select
            value={campaign.voices?.[key] ?? ""}
            onChange={(e) => chooseVoice(e.target.value)}
            className="min-h-10 w-full rounded border border-border bg-input px-3 text-foreground focus:border-gold focus:outline-none"
          >
            <option value="">Chosen by the app</option>
            {(["woman", "man"] as const).map((gender) => (
              <optgroup key={gender} label={gender === "woman" ? "Women" : "Men"}>
                {voicesOf(voices, language, gender).map((v) => (
                  <option key={v.name} value={v.name}>
                    {voiceLabel(v)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <DialogDescription>
          Your own picture is free, and you can also paste one here. A painted portrait looks like a
          photograph, follows this person's card and costs about as much as two messages.
        </DialogDescription>
        {portrait?.from === "uploaded" && (
          <label className="flex cursor-pointer items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={!!portrait.madeUp}
              onChange={(e) => give({ ...portrait, madeUp: e.target.checked })}
              className="mt-1"
            />
            This face is made up, not a real person, so painted scenes may show it.
          </label>
        )}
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
