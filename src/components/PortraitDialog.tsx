import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BigPicture } from "@/components/BigPicture";
import { Face } from "@/components/Face";
import { MoodPictures } from "@/components/MoodPictures";
import { PictureCropper } from "@/components/PictureCropper";
import { ThemeSettings } from "@/components/ThemeMusic";
import { VoiceSelect } from "@/components/VoiceSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { whyFailed } from "@/lib/ai-errors";
import { fullName, withVoice } from "@/lib/cast";
import { isChild } from "@/lib/feelings";
import { moodOf, MOODS } from "@/lib/mood";
import { namedCard } from "@/lib/characters";
import { pastedPictures } from "@/lib/pasted";
import { languageOf } from "@/lib/speech";
import { paintPortrait } from "@/lib/portrait.functions";
import {
  personForPainter,
  portraitFrom,
  portraitOf,
  withMoods,
  withPortrait,
} from "@/lib/portraits";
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
  /** True while the moods are painted from this picture. */
  const [moodsBusy, setMoodsBusy] = useState(false);
  /** A picture that is being moved and sized. */
  const [chosen, setChosen] = useState<File | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintPortrait);
  const portrait = portraitOf(campaign, name);

  const standing = namedCard(campaign.world.characters, name)?.standing;
  const mood = moodOf(standing);
  const key = fullName(campaign, name).toLowerCase();

  const give = (p: Portrait | null) => onChange((c) => withPortrait(c, name, p));

  const choose = (file?: File) => {
    if (!file || painting || moodsBusy) return;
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
      <DialogContent
        className="max-h-[92vh] max-w-md overflow-y-auto"
        onPaste={(e) => choose(pastedPictures(e)[0])}
      >
        <DialogTitle className="font-serif text-2xl font-medium">{name}</DialogTitle>
        <div className="flex justify-center py-2">
          {portrait ? (
            <BigPicture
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
        <VoiceSelect
          label="Voice in the story"
          language={languageOf(campaign.messages.at(-1)?.content ?? "")}
          value={campaign.voices?.[key]}
          onChoose={(voice, gender) => onChange((c) => withVoice(c, key, voice, gender))}
        />
        <ThemeSettings campaign={campaign} name={name} onChange={onChange} />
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
            disabled={painting || moodsBusy}
            onClick={() => fileRef.current?.click()}
            className="border-gold/60 text-gold"
          >
            Choose a picture
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={painting || moodsBusy}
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
              disabled={painting || moodsBusy}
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
        {portrait && (
          <MoodPictures
            image={portrait.image}
            moods={portrait.moods}
            child={isChild(campaign, name)}
            disabled={painting}
            onBusy={setMoodsBusy}
            onChange={(change) => onChange((c) => withMoods(c, name, portrait.image, change))}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
