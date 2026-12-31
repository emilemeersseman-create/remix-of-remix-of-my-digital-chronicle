import { useState } from "react";
import { SMALL_BUTTON } from "@/components/SetupFields";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { backup, useBackup, type Found } from "@/lib/backup";
import { LOAD_NOTE, WORDS } from "@/lib/ready-made";
import { isEmpty } from "@/lib/starting-points";

interface Props {
  className: string;
  children: React.ReactNode;
  onLoaded: () => void;
  /** Say here what goes wrong with the folder, where the backup menu is not on the page. */
  showHelp?: boolean;
}

const KEPT = "kept";
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Bring campaigns, house rules and starting points back from the backup folder. The player picks which. */
export function LoadBackup({ className, children, onLoaded, showHelp = false }: Props) {
  const { status, folder, help } = useBackup();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  if (status === "unsupported" || status === "framed")
    return showHelp ? (
      <p className="text-xs leading-snug text-muted-foreground">
        {status === "framed"
          ? "To load from a backup folder, open the app in its own tab."
          : "Loading from a backup folder needs Microsoft Edge or Chrome on a computer."}
      </p>
    ) : null;

  const start = async () => {
    if (!(await backup.ready())) return;
    // Choosing a folder already brings its house rules along.
    if (status === "off") onLoaded();
    setFound(null);
    setMessage("");
    setOpen(true);
    try {
      const all = await backup.find();
      setFound(all);
      setPicked([...all.campaigns.map((c) => c.campaign.id), KEPT]);
    } catch (e) {
      console.error("backup folder could not be read:", e);
      setMessage("The folder could not be read. Check that it still exists, or choose another one.");
    }
  };

  const load = async () => {
    if (!found) return;
    const campaigns = found.campaigns.map((c) => c.campaign).filter((c) => picked.includes(c.id));
    try {
      await backup.load(campaigns, picked.includes(KEPT) ? found.kept : undefined);
      setOpen(false);
    } catch (e) {
      console.error("loading failed:", e);
      setMessage("The house rules, starting points and pictures could not be saved in this browser.");
    }
    onLoaded();
  };

  const nothing = found && found.campaigns.length === 0 && isEmpty(found.kept);
  const box = (id: string, title: string, detail: string) => (
    <label key={id} className="flex items-start gap-3 rounded border border-border bg-card px-3 py-2">
      <input
        type="checkbox"
        className="mt-1.5 accent-gold"
        checked={picked.includes(id)}
        onChange={(e) => {
          const on = e.target.checked;
          setPicked((all) => (on ? [...all, id] : all.filter((x) => x !== id)));
        }}
      />
      <span className="min-w-0">
        <span className="block break-words font-serif text-base text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </label>
  );

  return (
    <>
      <button type="button" className={className} onClick={() => void start()}>
        {children}
      </button>
      {showHelp && help && (
        <p role="alert" className="mt-2 border-l-2 border-gold pl-2 text-xs leading-snug text-foreground">
          {help}
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogTitle className="font-serif text-xl text-gold">Load from "{folder}"</DialogTitle>
          <DialogDescription>
            {message
              ? message
              : !found
                ? "Reading the folder…"
                : nothing
                  ? "Everything in this folder is already in this browser."
                  : `These are missing in this browser, or newer in the folder. ${WORDS.many[0].toUpperCase()}${WORDS.many.slice(1)} you deleted here are listed too. ${LOAD_NOTE}`}
          </DialogDescription>
          {found && !nothing && (
            <div className="space-y-2">
              {!isEmpty(found.kept) &&
                box(
                  KEPT,
                  ["House rules and starting points", found.kept.pictures.length && "pictures"].filter(Boolean).join(", "),
                  [
                    found.kept.rules.length && count(found.kept.rules.length, "house rule"),
                    found.kept.points.length && count(found.kept.points.length, "starting point"),
                    found.kept.pictures.length && count(found.kept.pictures.length, "picture") + " for your collection",
                  ]
                    .filter(Boolean)
                    .join(", "),
                )}
              {found.campaigns.map(({ campaign: c, here }) =>
                box(
                  c.id,
                  c.title,
                  `${count(c.messages.length, "message")}, saved ${new Date(c.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}${here ? ". Replaces the older version here" : ""}`,
                ),
              )}
            </div>
          )}
          {found && found.broken > 0 && (
            <p className="text-xs text-destructive">{count(found.broken, "file")} could not be read.</p>
          )}
          {found && !nothing && (
            <button type="button" className={SMALL_BUTTON} disabled={picked.length === 0} onClick={() => void load()}>
              Load what is ticked
            </button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
