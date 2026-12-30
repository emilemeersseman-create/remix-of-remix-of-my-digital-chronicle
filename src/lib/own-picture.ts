import { useEffect, useState } from "react";
import { usePainting } from "./album";
import { inBox, type OwnPicture } from "./picture-box";
import { loadForPortrait } from "./pictures";
import { pictureKey } from "./types";

/** The address of one of the player's own pictures, undefined while it is looked up, null when it can't be opened. */
export function useOwnPicture(own?: OwnPicture): string | null | undefined {
  const boxed = own && inBox(own) ? own : undefined;
  const sent = own && !inBox(own) ? own : undefined;
  const kept = usePainting(boxed);
  const [found, setFound] = useState<{ key: string; url: string | null }>();
  const key = sent && pictureKey(sent);
  useEffect(() => {
    if (!sent || !key) return;
    let left = false;
    void loadForPortrait(sent)
      .catch(() => null)
      .then((url) => !left && setFound({ key, url }));
    return () => {
      left = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (boxed) return kept;
  return found && found.key === key ? found.url : undefined;
}
