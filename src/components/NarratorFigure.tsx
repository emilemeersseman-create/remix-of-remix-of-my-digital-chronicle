import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BigPicture } from "@/components/BigPicture";
import { DrawnNarrator } from "@/components/DrawnNarrator";
import { NarratorFaceDialog } from "@/components/NarratorFaceDialog";
import { Face } from "@/components/Face";
import { TalkingPhoto } from "@/components/TalkingPhoto";
import { narratorOf, withLips } from "@/lib/campaign-narrator";
import { fullName, rolesOf } from "@/lib/cast";
import { findFace } from "@/lib/face-finder";
import { inMood, isChild, moodNow } from "@/lib/feelings";
import { narrator, useNarrator } from "@/lib/narrator";
import { setNarratorFace, useNarratorFace, type NarratorFace } from "@/lib/narrator-face";
import { pictureMark } from "@/lib/picture-mark";
import { findMouth } from "@/lib/portrait.functions";
import { USUAL_MOUTH } from "@/lib/talking-photo";
import type { Campaign, Speaker } from "@/lib/types";

/** Pictures that were already searched for lips and eyes, or are being searched now. */
const looked = new Set<string>();

const FADE = 450;

/** Lets one picture turn into the next, for when the mood changes. */
function Fading({ image, children }: { image: string; children: ReactNode }) {
  const [under, setUnder] = useState(image);
  useEffect(() => {
    const timer = setTimeout(() => setUnder(image), FADE);
    return () => clearTimeout(timer);
  }, [image]);
  return (
    <div className="relative h-full w-full">
      {under !== image && (
        <img src={under} alt="" className="absolute inset-0 block h-full w-full object-cover" />
      )}
      <div
        key={image}
        className={`relative h-full w-full ${under !== image ? "face-turning" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}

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
        ) : (
          <Fading image={face.image}>
            {face.mouth ? (
              <TalkingPhoto image={face.image} mouth={face.mouth} />
            ) : (
              <img src={face.image} alt="" className="block h-full w-full object-cover" />
            )}
          </Fading>
        )}
      </div>
    </div>
  );
}

/** The same picture, which opens large when it is clicked. She goes on reading there. */
export function NarratorView({ face, name }: { face: NarratorFace; name?: string }) {
  return (
    <BigPicture
      alt={name ?? "The narrator"}
      className="block h-full w-full"
      large={
        <div className="size-[min(94vw,94vh)] overflow-hidden rounded">
          <NarratorPicture face={face} />
        </div>
      }
    >
      <NarratorPicture face={face} />
    </BigPicture>
  );
}

interface Props {
  campaign: Campaign;
  onChange: (change: (c: Campaign) => Campaign) => void;
  /** The newest reply, which the button reads. */
  latest?: { id: string; text: string; speakers?: Speaker[] };
  /** A small picture in one row, for when there is little room. */
  compact: boolean;
}

/** The narrator beside the story, with a button to have the newest reply read. */
export function NarratorFigure({ campaign, onChange, latest, compact }: Props) {
  const usual = useNarratorFace();
  const person = narratorOf(campaign);
  const face = person ? person.face : usual;
  const voice = person?.voice ?? "woman";
  const chosen = person?.chosen;
  useEffect(() => narrator.speakAs(voice, chosen), [voice, chosen]);

  // The narrator reads a character's lines in that character's voice.
  const open = useRef(campaign);
  open.current = campaign;
  useEffect(() => {
    let reading: Speaker[] = [];
    narrator.castWith({
      roles: (newest) => {
        reading = newest;
        const own = open.current.narrator?.name.toLowerCase();
        return rolesOf(open.current, newest).filter((r) => r.name.toLowerCase() !== own);
      },
      fullName: (name) => fullName(open.current, name, reading),
    });
    return () => narrator.castWith(null);
  }, []);

  // Find the lips and eyes in a picture that lacks them, such as a character's new portrait.
  // The browser does this. Only when it can't, one small look by the AI finds the lips.
  const runFind = useServerFn(findMouth);
  const pictured = face && face.kind !== "drawn" ? face : null;
  const unread = pictured && !pictured.mouth?.eyes ? pictured : null;
  useEffect(() => {
    if (!unread || looked.has(pictureMark(unread.image))) return;
    const { image, mouth: known } = unread;
    looked.add(pictureMark(image));
    findFace(image)
      .then((found) => found ?? { ...(known ?? USUAL_MOUTH), eyes: [] })
      .catch(async (e) => {
        console.error("the face finder could not be used:", e);
        return known ?? (await runFind({ data: { image } })).mouth ?? USUAL_MOUTH;
      })
      .then((mouth) => {
        if (mouth === known) return;
        if (person) onChange((c) => withLips(c, image, mouth));
        else return setNarratorFace({ ...unread, mouth });
      })
      .catch((e) => console.error("the lips were not found:", e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread?.image]);

  const speaking = useNarrator((s) => s.speakingId !== null);
  const [choosing, setChoosing] = useState(false);

  // The face follows what is read. In between, a character looks the way they feel now.
  const told = useNarrator((s) => (s.speaker === null ? s.feeling : null));
  const who = person?.name;
  const resting = useMemo(() => (who ? moodNow(campaign, who) : null), [campaign, who]);
  const feeling = told === "flirty" && who && isChild(campaign, who) ? null : told;
  const shown = pictured ? inMood(pictured, feeling ?? resting) : face;

  const button = (
    <button
      type="button"
      disabled={!speaking && !latest}
      onClick={() =>
        speaking
          ? narrator.stop()
          : latest && void narrator.play(latest.id, latest.text, latest.speakers)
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
      Change narrator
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
        {shown ? (
          <NarratorView face={shown} name={person?.name} />
        ) : (
          <div className="flex h-full items-center justify-center bg-secondary/40">
            <Face name={person?.name ?? ""} size={compact ? 52 : 160} />
          </div>
        )}
      </div>
      {person && !compact && (
        <p className="-mb-1 truncate font-serif text-xl text-foreground">{person.name}</p>
      )}
      {compact ? (
        button
      ) : (
        <div className="flex items-center justify-between gap-3">
          {change}
          {button}
        </div>
      )}
      {choosing && (
        <NarratorFaceDialog
          campaign={campaign}
          onChange={onChange}
          onClose={() => setChoosing(false)}
        />
      )}
    </section>
  );
}
