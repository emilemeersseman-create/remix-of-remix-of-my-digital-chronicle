import { BigPicture } from "@/components/BigPicture";
import { useOwnPicture } from "@/lib/own-picture";
import type { OwnPicture } from "@/lib/picture-box";

interface Props {
  picture: OwnPicture;
  /** The character who gave, showed or sent it. */
  by?: string;
  /** Missing while it can't be taken out. */
  onHide?: () => void;
}

/** One of the player's own pictures, shown with the reply where it fits. */
export function ShownPicture({ picture, by, onHide }: Props) {
  const url = useOwnPicture(picture);
  if (url === undefined) return null;
  return (
    <figure className="mt-4 w-fit max-w-full">
      {url ? (
        <BigPicture src={url} alt={by ? `Picture from ${by}` : "Your picture"} className="block max-w-full rounded border border-gold/30">
          <img src={url} alt={by ? `Picture from ${by}` : "Your picture"} className="block max-h-[28rem] max-w-full object-contain" />
        </BigPicture>
      ) : (
        <p className="text-xs text-muted-foreground">
          One of your pictures belongs here, but it could not be opened in this browser. Turn on your backup folder
          under Backup and reload the page.
        </p>
      )}
      <figcaption className="mt-1.5 flex flex-wrap items-baseline gap-x-4 text-[13px] text-muted-foreground">
        {by && <span>From {by}</span>}
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            title="Take it out of this reply. It can come again later"
            className="hover:text-gold hover:underline"
          >
            Doesn't fit here
          </button>
        )}
      </figcaption>
    </figure>
  );
}
