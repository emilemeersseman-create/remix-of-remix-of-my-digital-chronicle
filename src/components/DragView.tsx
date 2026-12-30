import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  label: string;
  width: number;
  height: number;
  /** What to show in the middle at first. */
  focus: { x: number; y: number };
  children: ReactNode;
}

const BUTTON =
  "size-10 rounded border border-border bg-background/90 text-lg leading-none text-foreground hover:border-gold hover:text-gold disabled:opacity-40";
const MIN = 0.4;
const MAX = 1.6;

/** A large drawing to drag around and zoom in on. */
export function DragView({ label, width, height, focus, children }: Props) {
  const view = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [scale, setScale] = useState(1);
  /** The spot that stays in the middle while zooming. */
  const middle = useRef(focus);

  useLayoutEffect(() => {
    const v = view.current;
    if (!v) return;
    v.scrollTo(middle.current.x * scale - v.clientWidth / 2, middle.current.y * scale - v.clientHeight / 2);
  }, [scale]);

  const zoom = (by: number) => {
    const v = view.current;
    if (!v) return;
    middle.current = {
      x: (v.scrollLeft + v.clientWidth / 2) / scale,
      y: (v.scrollTop + v.clientHeight / 2) / scale,
    };
    setScale((s) => Math.min(MAX, Math.max(MIN, s * by)));
  };

  return (
    <div className="relative h-full min-h-0">
      <div
        ref={view}
        role="group"
        aria-label={label}
        className="flex h-full cursor-grab overflow-auto rounded border border-border bg-[oklch(0.17_0.012_70)] active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.button !== 0) return; // A finger scrolls by itself.
          const v = e.currentTarget;
          drag.current = { x: e.clientX, y: e.clientY, left: v.scrollLeft, top: v.scrollTop, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (e.buttons === 0) return void (drag.current = null);
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
          if (d.moved) e.currentTarget.scrollTo(d.left - e.clientX + d.x, d.top - e.clientY + d.y);
        }}
        onClickCapture={(e) => {
          // Letting go after dragging is not a press on whatever is under the mouse.
          if (drag.current?.moved) e.stopPropagation();
          drag.current = null;
        }}
        onDragStart={(e) => e.preventDefault()}
      >
        <div className="m-auto shrink-0" style={{ width: width * scale, height: height * scale }}>
          <div
            className="relative origin-top-left select-none"
            style={{ width, height, transform: `scale(${scale})` }}
          >
            {children}
          </div>
        </div>
      </div>
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button type="button" aria-label="Zoom out" className={BUTTON} disabled={scale <= MIN} onClick={() => zoom(0.8)}>
          −
        </button>
        <button type="button" aria-label="Zoom in" className={BUTTON} disabled={scale >= MAX} onClick={() => zoom(1.25)}>
          +
        </button>
      </div>
    </div>
  );
}
