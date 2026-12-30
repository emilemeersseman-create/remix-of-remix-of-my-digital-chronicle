import { BigPicture } from "@/components/BigPicture";
import { usePainting } from "@/lib/album";
import type { BoxPicture } from "@/lib/types";

interface Props {
  picture: BoxPicture;
  /** The character who gave, showed or sent it. */
  by?: string;
  /** Missing while it can't be taken out. */
  onHide?: () => void;
}

/** One of the player's own pictures, shown with the reply where it fits. */
export function ShownPicture({ picture, by, onHide }: Props) {
  const url = usePainting(picture);
  if (url === undefined) return null;
  return (
    <figure className="mt-4 w-fit max-w-full">
      {url ? (
        <BigPicture src={url} alt={by ? `Picture from ${by}` : "Your picture"} className="block max-w-full rounded border border-gold/30">
          <img src={url} alt={by ? `Picture from ${by}` : "Your picture"} className="block max-h-[28rem] max-w-full object-contain" />
        </BigPicture>
      ) : (
        <p className="text-xs text-muted-foreground">
          One of your pictures belongs here, but it is not in this browser. If you had backups on, turn on the same
          folder under Backup and reload the page.
        </p>
      )}
      <figcaption className="mt-1.5 flex flex-wrap items-baseline gap-x-4 text-[13px] text-muted-foreground">
        {by && <span>From {by}</span>}
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            title="Take it out of this reply. It stays under My pictures and can come later"
            className="hover:text-gold hover:underline"
          >
            Doesn't fit here
          </button>
        )}
      </figcaption>
    </figure>
  );
}
