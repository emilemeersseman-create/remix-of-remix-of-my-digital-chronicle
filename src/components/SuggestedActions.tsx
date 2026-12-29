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
      className="mx-auto mb-3 grid max-w-3xl gap-2 sm:grid-cols-3"
    >
      {suggestions.map((text) => (
        <Button
          key={text}
          type="button"
          variant="outline"
          disabled={disabled}
          title={text}
          onClick={() => onPick(text)}
          className="h-auto items-start justify-start whitespace-normal border-gold/40 px-3 py-2 text-left font-serif text-sm font-normal leading-snug text-foreground/90 hover:bg-gold/10 hover:text-gold"
        >
          <span className="line-clamp-2 sm:line-clamp-4">{text}</span>
        </Button>
      ))}
    </div>
  );
}
