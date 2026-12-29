import { MOODS, type Mood } from "@/lib/mood";
import type { Portrait } from "@/lib/types";

const SKIP =
  /^(the|a|an|of|de|van|von|der|den|la|le|mr|mrs|ms|miss|dr|sir|lady|lord|madame|old|young)\.?$/i;

function initials(name: string): string {
  const words = name.split(/[\s-]+/).filter((w) => w && !SKIP.test(w));
  const first = words[0]?.[0] ?? name.trim()[0] ?? "?";
  return (first + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** Someone's portrait, or their initials while there is none. */
export function Face({
  name,
  portrait,
  size,
  className = "",
  mood = null,
  speaking = false,
}: {
  name: string;
  portrait?: Portrait;
  size: number;
  className?: string;
  /** How they feel about the player, shown as a coloured ring. */
  mood?: Mood | null;
  /** True while their voice is heard. */
  speaking?: boolean;
}) {
  const color = mood ? MOODS[mood].color : undefined;
  const shape = `shrink-0 rounded-full ${mood ? "border-[3px] face-mood" : "border-2 border-gold/60"} ${speaking ? "face-speaking" : ""} ${className}`;
  const ring = {
    width: size,
    height: size,
    ...(color && { borderColor: color, "--mood": color }),
  };
  return portrait ? (
    <img
      src={portrait.image}
      alt=""
      width={size}
      height={size}
      style={ring}
      className={`${shape} object-cover`}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ ...ring, fontSize: size * 0.36 }}
      className={`${shape} inline-flex select-none items-center justify-center bg-secondary font-serif leading-none text-gold-soft`}
    >
      {initials(name)}
    </span>
  );
}
