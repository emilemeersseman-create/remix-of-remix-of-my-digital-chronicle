import { useCallback, useEffect, useRef } from "react";
import { useMouth } from "@/hooks/use-mouth";
import { movingArea, openMouth, type Area, type Mouth } from "@/lib/talking-photo";

interface Ready {
  context: CanvasRenderingContext2D;
  picture: ImageData;
  area: Area;
  out: ImageData;
}

/** A painted face whose lips move with the voice. Everything happens in the browser. */
export function TalkingPhoto({ image, mouth }: { image: string; mouth: Mouth }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ready = useRef<Ready | null>(null);

  useEffect(() => {
    let left = false;
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (left || !canvas || !context) return;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      context.drawImage(img, 0, 0);
      const area = movingArea(mouth, canvas.width, canvas.height);
      ready.current = {
        context,
        area,
        picture: context.getImageData(0, 0, canvas.width, canvas.height),
        out: context.createImageData(area.width, area.height),
      };
    };
    img.src = image;
    return () => {
      left = true;
      ready.current = null;
    };
  }, [image, mouth]);

  useMouth(
    useCallback(
      (open) => {
        const r = ready.current;
        if (!r) return;
        openMouth(r.picture, r.out, r.area, mouth, open);
        r.context.putImageData(r.out, r.area.x, r.area.y);
      },
      [mouth],
    ),
  );

  return <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full object-cover" />;
}
