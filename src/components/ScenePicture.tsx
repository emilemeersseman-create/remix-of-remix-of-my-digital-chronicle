import { BigPicture } from "@/components/BigPicture";
import { PaintedWith } from "@/components/PaintedWith";
import { usePainting } from "@/lib/album";
import type { Painting } from "@/lib/types";

/** What is going on with the picture of a reply. A finished one is in the album. */
export interface Illustration {
  loading: boolean;
  error?: string;
  /** A picture that could not be kept, so it is only here until the page is left. */
  unkept?: Pick<Painting, "faces" | "second" | "milder"> & { image: string };
}

const NOTE = "mt-2 text-xs text-muted-foreground";

/** The painted scene under a reply. */
export function ScenePicture({ illustration, painting }: { illustration?: Illustration; painting?: Painting }) {
  const kept = usePainting(painting);
  const { unkept, error } = illustration ?? {};
  const image = unkept?.image ?? kept;
  const about = unkept ?? painting;
  return (
    <>
      {image && about && (
        <>
          <BigPicture
            src={image}
            alt="Illustration of this scene"
            className="mt-4 block w-full max-w-3xl rounded border border-gold/30"
          />
          <PaintedWith names={about.faces} />
          {!!about.milder && (
            <p className={NOTE}>
              The image models declined this scene as it is written, so this is a milder version of it (step{" "}
              {about.milder} of 4).
            </p>
          )}
          {about.second && (
            <p className={NOTE}>
              The first image model could not paint this scene, so a second one did. That costs about as much as four
              turns.
            </p>
          )}
          {unkept && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              This browser could not keep the picture, so it is not in your album. Right-click it to save it yourself.
            </p>
          )}
        </>
      )}
      {!unkept && kept === null && (
        <p className={NOTE}>
          A picture was painted here, but it is not in this browser. If you had backups on, turn on the same folder
          under Backup and reload the page.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
