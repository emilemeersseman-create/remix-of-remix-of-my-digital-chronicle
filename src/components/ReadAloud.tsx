import { Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { narrator, useNarrator } from "@/lib/narrator";

export function ReadAloud({ id, text }: { id: string; text: string }) {
  const speaking = useNarrator((s) => s.speakingId === id);
  const error = useNarrator((s) => (s.error?.id === id ? s.error.text : null));
  const label = speaking ? "Stop reading" : "Read aloud in a female voice";
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="border-gold/40 text-primary"
        onClick={() => (speaking ? narrator.stop() : void narrator.play(id, text))}
        aria-label={label}
        title={label}
      >
        {speaking ? <Square /> : <Volume2 />}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
