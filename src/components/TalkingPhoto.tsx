import { useEffect, useRef, useState } from "react";
import { createLife } from "@/lib/liveliness";
import { narrator, narratorState } from "@/lib/narrator";
import {
  drawEye,
  eyeArea,
  findLips,
  headOval,
  movingArea,
  openMouth,
  type Mouth,
} from "@/lib/talking-photo";

/** Smaller changes than this can't be seen, so they are not drawn. */
const VISIBLE = 0.004;

/**
 * A picture that speaks with the voice, blinks, glances aside and moves its
 * head a little. Everything happens in the browser. The head is a second copy
 * of the picture with soft edges, which moves over the still one.
 */
export function TalkingPhoto({
  image,
  mouth,
  whose = "narrator",
}: {
  image: string;
  mouth: Mouth;
  /** Whose lines move the lips. */
  whose?: "narrator" | "character";
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState(1);

  useEffect(() => {
    let frame = 0;
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !context) return;
      const { naturalWidth: width, naturalHeight: height } = img;
      setShape(width / height);
      canvas.width = width;
      canvas.height = height;
      context.drawImage(img, 0, 0);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const picture = context.getImageData(0, 0, width, height);
      const area = movingArea(mouth, width, height);
      const lips = findLips(picture, area, mouth);
      const out = context.createImageData(area.width, area.height);
      const eyes = (mouth.eyes ?? []).map((eye) => {
        const at = eyeArea(eye, width, height);
        return { eye, at, out: context.createImageData(at.width, at.height) };
      });

      const life = createLife();
      let open = 0;
      const drawn = { open: 0, shut: 0, glance: 0 };
      frame = requestAnimationFrame(function step(now) {
        const speaking = narratorState().speakingId !== null;
        const { shut, glance, turn, x, y } = life(now, speaking);
        // Lips have some weight: they follow the voice instead of jumping.
        open += (narrator.mouth(whose) - open) * 0.4;
        if (open < VISIBLE) open = 0;
        if (Math.abs(open - drawn.open) > VISIBLE || (open === 0 && drawn.open > 0)) {
          openMouth(picture, out, area, lips, open);
          context.putImageData(out, area.x, area.y);
          drawn.open = open;
        }
        if (Math.abs(shut - drawn.shut) + Math.abs(glance - drawn.glance) > 0) {
          for (const e of eyes) {
            drawEye(picture, e.out, e.at, e.eye, shut, glance);
            context.putImageData(e.out, e.at.x, e.at.y);
          }
          drawn.shut = shut;
          drawn.glance = glance;
        }
        canvas.style.transform = `translate(${x * 100}%, ${y * 100}%) rotate(${turn}deg)`;
        frame = requestAnimationFrame(step);
      });
    };
    img.src = image;
    return () => {
      img.onload = null;
      cancelAnimationFrame(frame);
    };
  }, [image, mouth, whose]);

  const { x, y, rx, ry } = headOval(mouth);
  const percent = (n: number) => `${(n * 100).toFixed(2)}%`;
  const oval = `radial-gradient(ellipse ${percent(rx)} ${percent(ry)} at ${percent(x)} ${percent(y)}, #000 60%, transparent)`;
  return (
    <div className="relative h-full w-full overflow-hidden [container-type:size]" aria-hidden="true">
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ width: `max(100cqw, ${100 * shape}cqh)`, aspectRatio: shape }}
      >
        <img src={image} alt="" className="absolute inset-0 block h-full w-full max-w-none" />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full"
          // The head turns around the neck.
          style={{ maskImage: oval, transformOrigin: `${percent(x)} ${percent(y + ry * 0.9)}` }}
        />
      </div>
    </div>
  );
}
