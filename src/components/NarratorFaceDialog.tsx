import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MoodPictures } from "@/components/MoodPictures";
import { PictureCropper } from "@/components/PictureCropper";
import { NarratorView } from "@/components/NarratorFigure";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Face } from "@/components/Face";
import { VoiceSelect } from "@/components/VoiceSelect";
import { whyFailed } from "@/lib/ai-errors";
import { isChild } from "@/lib/feelings";
import { findFace } from "@/lib/face-finder";
import { backup, useBackup, type SavedNarrator } from "@/lib/backup";
import {
  narratorOf,
  possibleNarrators,
  withNarrator,
  withNarratorPicture,
  withSamePicture,
} from "@/lib/campaign-narrator";
import { withVoice } from "@/lib/cast";
import { narrator, useNarrator } from "@/lib/narrator";
import {
  setNarratorFace,
  setNarratorMoods,
  useNarratorFace,
  type NarratorFace,
} from "@/lib/narrator-face";
import { findMouth, paintNarrator, paintPortrait } from "@/lib/portrait.functions";
import { personForPainter, withMoods } from "@/lib/portraits";
import { languageOf } from "@/lib/speech";
import { squarePicture, type Crop } from "@/lib/square";
import { USUAL_MOUTH, type Mouth } from "@/lib/talking-photo";
import type { Campaign } from "@/lib/types";

const SIZE = 768;
/** Kept inside the campaign, so smaller. */
const CHARACTER_SIZE = 512;
const SAMPLE =
  "Come closer. The night is young, and the city has so many secrets... Shall we begin?";

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onClose: () => void;
}

/** Choose who narrates, and the face: have one painted, use a picture, or keep what is there. */
export function NarratorFaceDialog({ campaign, onChange, onClose }: Props) {
  const usual = useNarratorFace();
  const person = narratorOf(campaign);
  const face = person ? person.face : usual;
  const people = possibleNarrators(campaign);
  const size = person ? CHARACTER_SIZE : SIZE;
  const speaking = useNarrator((s) => s.speakingId !== null);
  const [look, setLook] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);
  /** An uploaded picture that is being moved and sized. */
  const [chosen, setChosen] = useState<File | null>(null);
  const [note, setNote] = useState("");
  /** Pictures found in the backup folder, to choose from. */
  const [saved, setSaved] = useState<SavedNarrator[] | null>(null);
  const { status, folder, help } = useBackup();
  const folders = status !== "unsupported" && status !== "framed";
  const fileRef = useRef<HTMLInputElement>(null);
  const runPaint = useServerFn(paintNarrator);
  const runPortrait = useServerFn(paintPortrait);
  const runFind = useServerFn(findMouth);

  const wear = async (next: NarratorFace) => {
    if (person) {
      onChange((c) =>
        next.kind === "drawn" ? withSamePicture(c) : withNarratorPicture(c, next.image, next.mouth),
      );
      return;
    }
    await setNarratorFace(next).catch((e) => {
      console.error("the narrator's face was not kept:", e);
      setError("This browser could not keep that face, so it is gone when you close the page.");
    });
  };

  /** Look for the lips in a picture, so it can speak. The player can put them right afterwards. */
  const speakWith = async (kind: "painted" | "photo", image: string) => {
    const mouth = await findFace(image)
      // Without the face finder, for example when it can't be downloaded, the AI takes a look.
      .catch((e) => {
        console.error("the face finder could not be used:", e);
        return runFind({ data: { image } }).then((r) => r.mouth);
      })
      .catch((e) => {
        console.error("the lips were not found:", e);
        return null;
      });
    await wear({ kind, image, mouth: mouth ?? USUAL_MOUTH });
    setPlacing(!mouth);
  };

  const paint = async () => {
    setWorking(true);
    setError("");
    try {
      const painted = person
        ? await runPortrait({
            data: {
              person: [
                personForPainter(campaign, person.name).slice(0, 3500),
                look.trim() && `The player's wish for the look: ${look.trim()}`,
              ]
                .filter(Boolean)
                .join("\n"),
            },
          })
        : await runPaint({ data: { look } });
      const image = await squarePicture(painted.image, size);
      await speakWith("painted", image);
    } catch (e) {
      console.error("the narrator could not be painted:", e);
      setError(whyFailed(e, "The narrator could not be painted. Please try again."));
    } finally {
      setWorking(false);
    }
  };

  const choose = async (file: File, crop: Crop) => {
    setWorking(true);
    setError("");
    try {
      const image = await squarePicture(file, size, crop);
      setChosen(null);
      await speakWith("photo", image);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That picture could not be used.");
    } finally {
      setWorking(false);
    }
  };

  /** Do something with the backup folder, after asking for one if there is none. */
  const withFolder = async (work: () => Promise<void>) => {
    setError("");
    setNote("");
    if (!(await backup.ready())) return;
    try {
      await work();
    } catch (e) {
      console.error("the backup folder failed:", e);
      setError("The backup folder could not be used. Check that it still exists.");
    }
  };

  const save = () =>
    withFolder(async () => {
      if (!face || face.kind === "drawn") return;
      await backup.saveNarrator(face);
      setNote("The picture is in your backup folder.");
    });

  const lookInFolder = () =>
    withFolder(async () => {
      const all = await backup.narrators();
      setSaved(all);
      if (all.length === 0) setNote("There is no narrator picture in your backup folder yet.");
    });

  const pictured = face && face.kind !== "drawn" ? face : null;
  const mouth = pictured?.mouth ?? null;
  const move = (change: Partial<Mouth>) =>
    pictured && mouth && void wear({ ...pictured, mouth: { ...mouth, line: undefined, ...change } });

  if (chosen)
    return (
      <Dialog open onOpenChange={(open) => !open && setChosen(null)}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogTitle className="font-serif text-2xl font-medium">Place the face</DialogTitle>
          <DialogDescription>Put the whole head inside the box.</DialogDescription>
          <PictureCropper
            file={chosen}
            disabled={working}
            onDone={(crop) => void choose(chosen, crop)}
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
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogTitle className="font-serif text-2xl font-medium">The narrator</DialogTitle>
        <div className="space-y-2">
          <label htmlFor="narrator-who" className="text-sm text-foreground">
            Who reads the story aloud?
          </label>
          <select
            id="narrator-who"
            value={person?.name ?? ""}
            disabled={working}
            onChange={(e) => {
              const name = e.target.value || null;
              narrator.stop();
              setPlacing(false);
              setSaved(null);
              setNote("");
              onChange((c) => withNarrator(c, name));
            }}
            className="min-h-11 w-full rounded border border-border bg-input px-3 font-serif text-lg text-foreground focus:border-gold focus:outline-none"
          >
            <option value="">The narrator</option>
            {[...new Set([...(person ? [person.name] : []), ...people])].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {person && (
            <VoiceSelect
              label={`Voice of ${person.name}, also in the story`}
              language={languageOf(campaign.messages.at(-1)?.content ?? "")}
              value={person.chosen}
              onChoose={(voice, gender) =>
                onChange((c) => withVoice(c, person.name, voice, gender))
              }
            />
          )}
        </div>
        <div className="relative mx-auto size-64 overflow-hidden rounded border border-gold/40">
          {face ? (
            <NarratorView face={face} name={person?.name} />
          ) : (
            <div className="flex h-full items-center justify-center bg-secondary/40">
              <Face name={person?.name ?? ""} size={128} />
            </div>
          )}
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

        {pictured && !mouth && (
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => {
              setWorking(true);
              void speakWith(pictured.kind, pictured.image).finally(() => setWorking(false));
            }}
          >
            {working ? "Looking for the lips…" : "Make the lips move"}
          </Button>
        )}

        {mouth && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => (speaking ? narrator.stop() : void narrator.play("sample", SAMPLE))}
              >
                {speaking ? "Stop" : "Hear and see"}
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
                  Put the gold line between the lips, from corner to corner.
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
          {person
            ? `${person.name} reads with the same picture as in the story, unless you choose another one here. The story itself is still written the same way. A painted picture costs about as much as two messages, and your own is free.`
            : "Her lips move while she reads, and she blinks and looks around. A painted face looks like a photograph, is made up, and costs about as much as two or three messages, once. Your own picture is free."}{" "}
          Use a made-up face, not a real person, that looks straight ahead with a closed mouth.
        </DialogDescription>

        <div className="space-y-2">
          <label htmlFor="narrator-look" className="text-sm text-foreground">
            {person ? "Any wishes for a painted picture?" : "How should she look?"} You can leave
            this empty.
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
            if (file) setChosen(file);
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
            {working ? "One moment…" : pictured ? "Paint a new face" : "Paint a lifelike face"}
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
          {(person ? person.own : pictured) && (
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
              {person ? "Same picture as the character" : "Back to the drawing"}
            </Button>
          )}
        </div>
        {pictured &&
          (person?.own ? (
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              {person.name} has moods only with the picture from the story, not with this separate one.
            </p>
          ) : (
            <MoodPictures
              image={pictured.image}
              moods={pictured.moods}
              child={!!person && isChild(campaign, person.name)}
              disabled={working}
              onBusy={setWorking}
              onChange={(change) => {
                if (person)
                  onChange((c) => withMoods(c, person.name, pictured.image, change));
                else
                  void setNarratorMoods(pictured.image, change).catch((e) => {
                    console.error("the narrator's moods were not kept:", e);
                    setError(
                      "This browser could not keep the moods, so they are gone when you close the page.",
                    );
                  });
              }}
            />
          ))}
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">
            {folders
              ? `Keep this picture in your backup folder${folder ? ` "${folder}"` : ""}. Both apps can load it from there.`
              : status === "framed"
                ? "To keep this picture in a backup folder, open the app in its own tab."
                : "Keeping this picture in a backup folder needs Microsoft Edge or Chrome on a computer."}
          </p>
          {folders && (
            <div className="flex flex-wrap gap-2">
              {pictured && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={working}
                  onClick={() => void save()}
                >
                  Save to backup folder
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                disabled={working}
                onClick={() => void lookInFolder()}
              >
                Load from backup folder
              </Button>
            </div>
          )}
          {saved && saved.length > 0 && (
            <div role="group" aria-label="Saved narrators" className="grid grid-cols-4 gap-2">
              {saved.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  disabled={working}
                  aria-label={`Use ${s.name}`}
                  title={s.name}
                  onClick={() => {
                    setPlacing(false);
                    setSaved(null);
                    void wear(s.face);
                  }}
                  className="overflow-hidden rounded border border-border hover:border-gold"
                >
                  <img
                    src={s.face.image}
                    alt=""
                    className="block aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
          {(note || help) && (
            <p role="status" className="text-sm text-gold-soft">
              {note || help}
            </p>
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
