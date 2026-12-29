import { RefreshCw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { undoLastAction, withoutLastReply } from "@/lib/undo";
import type { Campaign } from "@/lib/types";

interface Props {
  campaign: Campaign;
  onUndo: () => void;
  onRetry: () => void;
}

/** Below the newest message: take the last action back, or have it answered again. */
export function TurnActions({ campaign, onUndo, onRetry }: Props) {
  if (campaign.messages.length === 0) return null;
  const failed = campaign.messages.at(-1)?.role === "user";
  const acted = campaign.messages.some((m) => m.role === "user");
  const canUndo = undoLastAction(campaign) !== null;
  const canRetry = withoutLastReply(campaign) !== null;
  const tooOld =
    "The record of this turn is from before undo existed. It works from your next action on.";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {failed && (
        <span className="text-sm text-muted-foreground">This action has no reply yet.</span>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!canRetry}
        onClick={onRetry}
        title={canRetry ? "Costs one normal turn" : tooOld}
        className="border-gold/40 text-gold-soft"
      >
        <RefreshCw /> {failed ? "Send again" : "New reply"}
      </Button>
      {acted && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canUndo}
          onClick={onUndo}
          title={canUndo ? "Free. Your words go back into the text box." : tooOld}
          className="border-gold/40 text-gold-soft"
        >
          <Undo2 /> Undo my last action
        </Button>
      )}
    </div>
  );
}
