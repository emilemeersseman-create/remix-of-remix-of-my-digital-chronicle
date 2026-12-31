import { useState } from "react";
import { LoadBackup } from "@/components/LoadBackup";
import { backup, useBackup } from "@/lib/backup";

const ITEM =
  "block w-full rounded px-2 py-2 text-left text-sm text-foreground transition-colors hover:bg-secondary";
const STATUS = { on: "On", paused: "Paused", off: "Off", framed: "Off", unsupported: "Off" };

/** Automatic backups to a folder on this computer. */
export function BackupMenu({ onLoaded }: { onLoaded: () => void }) {
  const [open, setOpen] = useState(false);
  const { status, folder, savedAt, help } = useBackup();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Automatic backups to a folder on this computer"
        className="rounded border border-border min-h-10 px-3.5 text-[13px] text-foreground hover:border-gold hover:text-gold"
      >
        Backup: <span className="text-gold">{STATUS[status]}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full lg:left-auto lg:right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded border border-border bg-popover p-2 shadow-gold">
          <p className="px-2 py-1 text-xs leading-snug text-muted-foreground">
            {status === "unsupported"
              ? "Automatic backups need Microsoft Edge or Chrome on a computer. Until then, save chronicles to a file yourself."
              : status === "framed"
                ? "Folders can't be chosen inside the Lovable preview. Open the app in its own tab and turn on backups there. Chronicles from this preview may not be in that tab: save them to a file here and load the file there."
                : folder
                  ? `Every chronicle is saved to your folder "${folder}" after each turn. Your house rules, starting points, painted scenes and own pictures are saved there too. The last seven days with changes are kept.`
                  : "Choose a folder on this computer, and every chronicle is saved there after each turn, along with your house rules, starting points and own pictures."}
            {savedAt &&
              ` Last backup: ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`}
          </p>
          {help && (
            <p
              role="alert"
              className="mx-2 my-1 border-l-2 border-gold pl-2 text-xs leading-snug text-foreground"
            >
              {help}
            </p>
          )}
          {status === "paused" && (
            <button type="button" className={ITEM} onClick={() => void backup.resume()}>
              Resume backups
            </button>
          )}
          {folder && (
            <LoadBackup className={ITEM} onLoaded={onLoaded}>
              Load from this folder…
            </LoadBackup>
          )}
          {status !== "unsupported" && status !== "framed" && (
            <button type="button" className={ITEM} onClick={() => void backup.choose()}>
              {folder ? "Choose another folder…" : "Choose a folder…"}
            </button>
          )}
          {folder && (
            <button type="button" className={ITEM} onClick={() => void backup.stop()}>
              Stop backing up
            </button>
          )}
        </div>
      )}
    </div>
  );
}
