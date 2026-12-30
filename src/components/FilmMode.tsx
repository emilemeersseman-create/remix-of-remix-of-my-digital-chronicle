import { useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Minimize, Play, Square } from "lucide-react";
import { SceneBackdrop, SceneWeather } from "@/components/SceneBackdrop";
import { usePainting } from "@/lib/album";
import { useOwnPicture } from "@/lib/own-picture";
import { facesNow } from "@/lib/feelings";
import { leaveScreen, onLeftScreen } from "@/lib/film";
import { narrator, narratorState, useNarrator } from "@/lib/narrator";
import { newestByMessage } from "@/lib/paintings";
import { ownPictures, shownIn } from "@/lib/picture-box";
import { lightFilter, paintedPlace } from "@/lib/places";
import { sceneOf } from "@/lib/scene";
import { cueAt, cuesOf } from "@/lib/subtitles";
import type { Campaign } from "@/lib/types";

/** The controls hide when nothing has moved for this long, in milliseconds. */
const REST = 2800;
/** Words of the narrator up to this many letters belong to the line before them. */
const SHORT = 60;

const CONTROL =
  "pointer-events-auto inline-flex size-11 items-center justify-center rounded-full bg-black/55 text-white/85 hover:bg-black/80 hover:text-white";

/** The place of the story, filling the screen. */
function Place({ campaign }: { campaign: Campaign }) {
  const { setup, world, messages } = campaign;
  const scene = useMemo(() => sceneOf({ setup, world, messages }), [setup, world, messages]);
  const view = campaign.drawnPlaces ? undefined : paintedPlace(campaign, scene.where);
  if (!view)
    return (
      <SceneBackdrop place={scene.place} light={scene.light} weather={scene.weather} modern={scene.modern} tall />
    );
  return (
    <>
      <img
        src={view.image}
        alt=""
        className="film-drift absolute inset-0 h-full w-full object-cover"
        style={{ filter: lightFilter(view.light, scene.light) }}
      />
      {scene.place !== "indoors" && <SceneWeather weather={scene.weather} tall />}
    </>
  );
}

/** What is read right now, two lines at a time, with the face of whoever says it. */
function Subtitles({ campaign }: { campaign: Campaign }) {
  const saying = useNarrator((s) => s.saying);
  const speaker = useNarrator((s) => s.speaker);
  const feeling = useNarrator((s) => s.feeling);
  const faceOf = useMemo(() => facesNow(campaign), [campaign]);
  const cues = useMemo(() => cuesOf(saying ?? ""), [saying]);
  const [from, setFrom] = useState(0);

  useEffect(() => {
    setFrom(0);
    if (cues.length < 2) return;
    const timer = setInterval(() => {
      const letter = narrator.letter();
      // Subtitles never go back, also when the voice was a little ahead of the estimate.
      if (letter !== null) setFrom((now) => Math.max(now, cueAt(cues, letter)?.from ?? 0));
    }, 120);
    return () => clearInterval(timer);
  }, [cues]);

  // A short "she says" between two lines doesn't take her face away.
  const [last, setLast] = useState<string | null>(null);
  const aside = saying !== null && saying.length < SHORT;
  useEffect(() => {
    if (speaker || !aside) setLast(speaker);
  }, [speaker, aside]);
  const onScreen = speaker ?? (aside ? last : null);

  const cue = cueAt(cues, from);
  if (!cue) return null;
  const portrait = onScreen ? faceOf(onScreen, speaker ? feeling : null) : undefined;
  return (
    <div className="flex items-end justify-center gap-[clamp(1rem,2.5vw,2.5rem)]">
      {portrait && (
        <img
          key={onScreen}
          src={portrait.image}
          alt=""
          className="film-in size-[clamp(5.5rem,min(24vh,26vw),17rem)] shrink-0 rounded object-cover shadow-[0_6px_40px_rgb(0_0_0/0.7)]"
        />
      )}
      <div className={portrait ? "min-w-0 w-[24em] text-left" : "min-w-0 max-w-[30em] text-center"} style={{ fontSize: "clamp(1.35rem, 2.5vw, 2.5rem)" }}>
        {speaker && <p className="mb-1 font-sans text-[0.5em] text-gold-soft [text-shadow:0_1px_4px_#000]">{speaker}</p>}
        <p className="text-balance font-serif leading-[1.3] text-white [text-shadow:0_0_3px_#000,0_2px_10px_#000]">
          {cue.text}
        </p>
      </div>
    </div>
  );
}

interface Props {
  campaign: Campaign;
  /** True while the Chronicler writes. */
  loading: boolean;
  error: string | null;
  /** A picture of the newest reply that could not be kept in the album. */
  unkept?: string;
  onSend: (text: string) => void;
  /** Leave, with what was typed but not sent. */
  onClose: (typed: string) => void;
}

/** The story as a film: the picture, the voice and subtitles. Everything else shows only when it is needed. */
export function FilmMode({ campaign, loading, error, unkept, onSend, onClose }: Props) {
  const latest = campaign.messages.filter((m) => m.role === "assistant").at(-1);
  const reading = useNarrator((s) => s.speakingId !== null);
  const voiceError = useNarrator((s) => (s.error && s.error.id === latest?.id ? s.error.text : null));
  const [typed, setTyped] = useState("");
  const [awake, setAwake] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);

  // A painted scene or the player's own picture comes first, and else the place.
  const painting = latest && newestByMessage(campaign.paintings).get(latest.id);
  const own = useOwnPicture(latest && shownIn(latest, ownPictures(campaign)));
  const painted = usePainting(painting);
  const picture = unkept ?? painted ?? own;

  const words = useRef(typed);
  words.current = typed;
  const close = useRef(onClose);
  close.current = onClose;
  const leave = () => {
    leaveScreen();
    close.current(words.current.trim());
  };
  useEffect(() => onLeftScreen(() => close.current(words.current.trim())), []);

  // A film is always read, also when automatic reading is off.
  const newest = useRef(latest);
  newest.current = latest;
  const read = () => {
    const m = newest.current;
    if (m) void narrator.play(m.id, m.content, m.speakers);
  };
  const id = latest?.id;
  useEffect(() => {
    if (id && !narratorState().speakingId) read();
  }, [id]);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wake = () => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), REST);
  };
  useEffect(() => {
    wake();
    return () => clearTimeout(timer.current);
  }, []);

  const waiting = !reading && !loading;
  const controls = awake || waiting || typed !== "";
  const say = campaign.scenePace === "talk";
  const hidden = "pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100";

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && leave()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          ref={boxRef}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            boxRef.current?.focus();
          }}
          onPointerMove={wake}
          onPointerDown={wake}
          onKeyDown={wake}
          className={`fixed inset-0 z-[70] overflow-hidden bg-black outline-none ${controls ? "" : "cursor-none"}`}
        >
          <DialogPrimitive.Title className="sr-only">{campaign.title}, full screen</DialogPrimitive.Title>
          {picture ? (
            <div key={picture} className="film-in absolute inset-0">
              <img src={picture} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-2xl" />
              <img src={picture} alt="The scene" className="absolute inset-0 h-full w-full object-contain" />
            </div>
          ) : (
            <Place campaign={campaign} />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-black/70 via-black/35 to-transparent" />

          <div className={`pointer-events-none absolute right-4 top-4 flex gap-2 transition-opacity duration-500 ${controls ? "" : hidden}`}>
            {latest && !loading && (
              <button
                type="button"
                onClick={() => (reading ? narrator.stop() : read())}
                aria-label={reading ? "Stop reading" : "Read again"}
                title={reading ? "Stop reading" : "Read again"}
                className={CONTROL}
              >
                {reading ? <Square className="size-4" /> : <Play className="size-4" />}
              </button>
            )}
            <button type="button" onClick={leave} aria-label="Leave full screen" title="Leave full screen" className={CONTROL}>
              <Minimize className="size-5" />
            </button>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-[3vh] px-[5vw] pb-[4vh]">
            <Subtitles campaign={campaign} />
            {loading && !reading && (
              <p className="film-waiting text-center font-serif text-xl italic text-white/80">the Chronicler writes…</p>
            )}
            {(error || voiceError) && !loading && (
              <p role="alert" className="mx-auto max-w-2xl rounded bg-black/75 px-4 py-2 text-center text-sm text-white">
                {error ?? voiceError}
              </p>
            )}
            {!loading && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = typed.trim();
                  if (!text) return;
                  setTyped("");
                  narrator.stop();
                  boxRef.current?.focus();
                  onSend(text);
                }}
                className={`pointer-events-auto mx-auto w-full max-w-3xl transition-opacity duration-500 ${controls ? "" : hidden}`}
              >
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  aria-label={say ? "What do you say?" : "What do you do?"}
                  placeholder={say ? "What do you say?" : "What do you do?"}
                  className="w-full rounded border border-white/25 bg-black/60 px-4 py-3 font-serif text-lg text-white placeholder:text-white/60 focus:border-gold focus:outline-none"
                />
              </form>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
