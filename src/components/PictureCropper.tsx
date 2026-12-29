import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { findFace } from "@/lib/face-finder";
import { cropAround, fitCrop, startCrop, type Crop } from "@/lib/square";

interface Props {
  file: File;
  disabled?: boolean;
  onDone: (crop: Crop) => void;
  onCancel: () => void;
}

const MAX_ZOOM = 6;

/** Move and size a picture behind a square window, to choose the part to keep. */
export function PictureCropper({ file, disabled = false, onDone, onCancel }: Props) {
  const [url, setUrl] = useState("");
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [broken, setBroken] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const shown = useRef("");
  shown.current = url;
  const held = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    setSize(null);
    setCrop(null);
    setBroken(false);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const short = size ? Math.min(size.width, size.height) : 1;
  const zoom = crop ? short / crop.side : 1;

  const change = (edit: (c: Crop) => Crop) => {
    touched.current = true;
    setCrop((c) => (c && size ? fitCrop(edit(c), size.width, size.height) : c));
  };
  const zoomTo = (next: number) =>
    change((c) => {
      const side = short / Math.min(MAX_ZOOM, Math.max(1, next));
      // Sizing happens around the middle of the window.
      return { x: c.x + (c.side - side) / 2, y: c.y + (c.side - side) / 2, side };
    });
  /** Move the picture by this many screen pixels. */
  const moveBy = (dx: number, dy: number) => {
    const shown = boxRef.current?.clientWidth || 1;
    change((c) => ({ ...c, x: c.x - (dx * c.side) / shown, y: c.y - (dy * c.side) / shown }));
  };

  // React listens to the wheel passively, which would scroll the window too.
  const wheel = useRef<(e: WheelEvent) => void>(() => {});
  wheel.current = (e) => {
    e.preventDefault();
    zoomTo(zoom * Math.exp(-e.deltaY * 0.0015));
  };
  useEffect(() => {
    const box = boxRef.current;
    const listen = (e: WheelEvent) => wheel.current(e);
    box?.addEventListener("wheel", listen, { passive: false });
    return () => box?.removeEventListener("wheel", listen);
  }, []);

  return (
    <div className="space-y-4">
      <div
        ref={boxRef}
        role="group"
        aria-label="Move the picture"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!held.current) return;
          moveBy(e.clientX - held.current.x, e.clientY - held.current.y);
          held.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (held.current = null)}
        onPointerCancel={() => (held.current = null)}
        onKeyDown={(e) => {
          const step = {
            ArrowLeft: [12, 0],
            ArrowRight: [-12, 0],
            ArrowUp: [0, 12],
            ArrowDown: [0, -12],
          }[e.key];
          if (!step) return;
          e.preventDefault();
          moveBy(step[0], step[1]);
        }}
        className="relative mx-auto size-80 max-w-full cursor-grab touch-none select-none overflow-hidden rounded border border-gold/60 bg-input active:cursor-grabbing"
      >
        {url && !broken && (
          <img
            src={url}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
              setSize({ width, height });
              setCrop(startCrop(width, height));
              touched.current = false;
              // Start with the head in the window, unless the player was faster.
              findFace(url)
                .then((face) => {
                  if (face && !touched.current && shown.current === url)
                    setCrop(cropAround(face, width, height));
                })
                .catch((e) => console.error("the face finder could not be used:", e));
            }}
            onError={() => setBroken(true)}
            className="absolute max-w-none"
            style={
              size && crop
                ? {
                    width: `${(size.width / crop.side) * 100}%`,
                    height: `${(size.height / crop.side) * 100}%`,
                    left: `${(-crop.x / crop.side) * 100}%`,
                    top: `${(-crop.y / crop.side) * 100}%`,
                  }
                : { opacity: 0 }
            }
          />
        )}
      </div>
      {broken ? (
        <p role="alert" className="text-sm text-destructive">
          That picture could not be opened. Choose a JPEG, PNG, WebP or GIF picture.
        </p>
      ) : (
        <>
          <p className="text-center text-sm text-muted-foreground">
            Drag the picture to move it, and make it bigger or smaller with the slider or your mouse
            wheel.
          </p>
          <label className="flex items-center gap-3 text-sm">
            <span className="shrink-0">Size</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={Math.log(zoom) / Math.log(MAX_ZOOM)}
              onChange={(e) => zoomTo(Math.pow(MAX_ZOOM, Number(e.target.value)))}
              className="min-w-0 flex-1 accent-[var(--gold)]"
            />
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !crop}
          onClick={() => crop && onDone(crop)}
          className="border-gold/60 text-gold"
        >
          {disabled ? "One moment…" : "Use this picture"}
        </Button>
        <Button type="button" variant="ghost" disabled={disabled} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
