import { Button } from "@/components/ui/button";

interface Props {
  suggestions: string[];
  disabled: boolean;
  onPick: (text: string) => void;
}

/** Suggestions from the latest reply. Pressing one only fills the text box; the player still sends it. */
export function SuggestedActions({ suggestions, disabled, onPick }: Props) {
  if (suggestions.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Suggested actions"
      className="mb-3 flex snap-x gap-2 overflow-x-auto sm:grid sm:grid-cols-3 sm:overflow-visible"
    >
      {suggestions.map((text) => (
        <Button
          key={text}
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onPick(text)}
          className="h-auto w-[78%] shrink-0 snap-start items-start sm:w-auto justify-start whitespace-normal border-gold/40 px-4 py-3 text-left font-serif text-base font-normal leading-snug 2xl:text-lg 2xl:leading-snug text-foreground/90 hover:bg-gold/10 hover:text-gold"
        >
          <span className="min-w-0 break-words">{text}</span>
        </Button>
      ))}
    </div>
  );
}
