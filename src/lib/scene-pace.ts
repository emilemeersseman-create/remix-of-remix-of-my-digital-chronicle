/** How a scene is told, from the slowest to the fastest. The slider shows them in this order. */
export type ScenePace = "talk" | "linger" | "normal" | "move";

export const SCENE_PACES: { id: ScenePace; label: string; blurb: string }[] = [
  { id: "talk", label: "Conversation", blurb: "Short lines back and forth with one person. What you type is said aloud; put what you do between *stars*." },
  { id: "linger", label: "Every detail", blurb: "Slow and close, with everything you see, hear and feel. Longer replies, so they cost a little more." },
  { id: "normal", label: "Normal", blurb: "The usual mix of story and talk." },
  { id: "move", label: "Keep it moving", blurb: "Skips the dull parts and stops where you have something to decide." },
];

const NOTES: Record<ScenePace, string> = {
  talk: `SCENE PACE: CONVERSATION. The player is talking with one person: whoever they address, or else whoever they were just talking with. For this reply, these rules replace the usual length, layout and ending.
- The message is what the player character says aloud, also without quotation marks. What stands between *stars*, or clearly tells what they do, is done and not said.
- Give only that person's answer: one to three short spoken lines, at most 60 words in all. At most one short sentence of narration, only for a gesture or silence that means something. No scenery, no thoughts, no recap of what was just said.
- Talk the way people really talk: half sentences, pauses, dodging, changing the subject, asking something back only when they want to know. They can be brief, bored, wrong or busy, and can end the conversation.
- Others stay in the background, unless one of them truly would cut in.
- No time passes beyond the talk itself. If the player does something other than talk, tell what comes of it in one or two sentences.`,
  linger: `SCENE PACE: EVERY DETAIL. For this reply, this replaces the usual length and speed: four to six paragraphs that cover only the next moments. Stay close: light, sounds, smells, textures, small gestures, the pauses between words. Every detail is new and belongs to this place and these people; never pad, and never repeat a detail from earlier replies. Still end on a live beat.`,
  normal: `SCENE PACE: NORMAL. Use the usual length and layout, also where earlier replies here are much shorter or longer.`,
  move: `SCENE PACE: KEEP IT MOVING. For this reply, this replaces the usual length and speed: one to three short paragraphs. Settle the player's action quickly, pass over travel, waiting, routine and small talk in a sentence, and go on to the next moment that matters. That may be hours or days later, or longer where the story already moves that fast; say how much time went by, and count the money for it. Never skip past a due date, an appointment, a danger or anything the player would want to decide, and never decide it for them. Stop there.`,
};

/** What the storyteller hears about the pace. It goes with the newest message, because it can change every turn. */
export const scenePaceNote = (pace: ScenePace): string => NOTES[pace];

/** How a reply in a conversation ends. It leaves out the ledger while nothing in it changes, which keeps it short. */
export const TALK_ENDING =
  "END THIS REPLY like this, also where earlier replies here end differently. Leave the ledger out: the app keeps showing the last one. Only when money or belongings changed hands, or something else in it truly changed, write it in full in its usual place. Then a horizontal rule, **What will you do?** and the three suggestions, each something the player could say next in at most 12 words. Then the Place line (Place: <building or spot>, <town>, exactly as before when the story is still there), and last the Present line. Every spoken line has its [[name|w]] or [[name|m]] mark right before the quotation mark.";

/** The pace as it is kept on a message. The normal one is left out. */
export const keptPace = (pace: ScenePace | undefined): { pace?: ScenePace } =>
  pace && pace !== "normal" ? { pace } : {};

/** How much messages weigh for the record. Those of a conversation are short, so the record can wait twice as long. */
export const weight = (messages: { pace?: ScenePace }[]): number =>
  messages.reduce((n, m) => n + (m.pace === "talk" ? 0.5 : 1), 0);
