import { useEffect, useState } from "react";
import { backup, useBackup } from "@/lib/backup";
import { storage } from "@/lib/storage";

/** Tells the player when saving or backing up needs attention. Otherwise shows nothing. */
export function SaveNotice() {
  const [saveError, setSaveError] = useState<string | null>(null);
  const { status, folder, error, help } = useBackup();
  useEffect(() => {
    const sync = () => setSaveError(storage.lastError());
    sync();
    return storage.subscribe(sync);
  }, []);

  const problem = saveError ?? error;
  if (problem)
    return (
      <div
        role="alert"
        className="border-b border-destructive/50 bg-destructive/10 px-6 py-2 text-sm text-foreground"
      >
        {problem}
      </div>
    );
  if (status !== "paused") return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-gold/30 bg-gold/10 px-6 py-2 text-sm text-foreground">
      {help ??
        `Backups to "${folder}" are paused, because the browser wants your permission again.`}
      <button
        type="button"
        onClick={() => void backup.resume()}
        className="rounded border border-gold/50 px-3 py-1 text-xs text-gold-soft hover:bg-gold/20"
      >
        Resume backups
      </button>
    </div>
  );
}
