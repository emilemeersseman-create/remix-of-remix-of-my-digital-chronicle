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
}: {
  name: string;
  portrait?: Portrait;
  size: number;
  className?: string;
}) {
  const shape = `shrink-0 rounded-full border-2 border-gold/60 ${className}`;
  return portrait ? (
    <img
      src={portrait.image}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`${shape} object-cover`}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={`${shape} inline-flex select-none items-center justify-center bg-secondary font-serif leading-none text-gold-soft`}
    >
      {initials(name)}
    </span>
  );
}
