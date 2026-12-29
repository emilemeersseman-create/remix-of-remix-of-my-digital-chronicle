import { Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { narrator, useNarrator } from "@/lib/narrator";
import type { Speaker } from "@/lib/types";

export function ReadAloud({
  id,
  text,
  speakers,
}: {
  id: string;
  text: string;
  speakers?: Speaker[];
}) {
  const speaking = useNarrator((s) => s.speakingId === id);
  const error = useNarrator((s) => (s.error?.id === id ? s.error.text : null));
  const label = speaking ? "Stop reading" : "Read aloud";
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="border-gold/40 text-primary"
        onClick={() => (speaking ? narrator.stop() : void narrator.play(id, text, speakers))}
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
