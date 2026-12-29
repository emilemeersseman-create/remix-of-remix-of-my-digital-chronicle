/** Where the lips are in a picture. All three are fractions of its width and height. */
export interface Mouth {
  /** The middle of the line between the lips. */
  x: number;
  y: number;
  /** From one corner of the mouth to the other. */
  width: number;
}

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const WIDEST = 0.3;

/** The part of the picture that moves: the lower lip, the chin and a little of the cheeks. */
export function movingArea(mouth: Mouth, width: number, height: number): Area {
  const w = mouth.width * width;
  const x = Math.max(0, Math.floor(mouth.x * width - w));
  const y = Math.max(0, Math.floor(mouth.y * height - w * 0.12));
  return {
    x,
    y,
    width: Math.max(1, Math.min(width, Math.ceil(mouth.x * width + w)) - x),
    height: Math.max(1, Math.min(height, Math.ceil(mouth.y * height + w * 1.5)) - y),
  };
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * Draw the moving area with the mouth opened by `amount` (0 to 1): what lies
 * below the lips slides down and is squeezed together towards the chin, and the
 * gap it leaves is filled with the dark of the mouth. `out` has the size of the area.
 */
export function openMouth(
  picture: Pixels,
  out: Pixels,
  area: Area,
  mouth: Mouth,
  amount: number,
): void {
  const cx = mouth.x * picture.width;
  const lips = mouth.y * picture.height;
  const half = (mouth.width * picture.width) / 2;
  const drop = Math.max(0, Math.min(1, amount)) * half * 2 * WIDEST;
  const reach = half * 2 * 1.45;

  for (let j = 0; j < area.height; j++) {
    for (let i = 0; i < area.width; i++) {
      const px = area.x + i;
      const py = area.y + j;
      const across = Math.abs(px + 0.5 - cx) / half;
      // The gap is a lens between the corners; the jaw around it follows less and less.
      const gap = across < 1 ? drop * (1 - across * across) : 0;
      const jaw = drop * 0.55 * (1 - smooth((across - 0.6) / 1.3));
      const below = py + 0.5 - lips;
      let from = py;
      let shade = 0;
      if (below > 0 && drop > 0) {
        if (below < gap) shade = Math.min(1, Math.min(below, gap - below) / 1.5 + 0.35);
        const move = Math.max(gap, jaw);
        const left = 1 - smooth((below - move) / Math.max(1, reach - move));
        from = Math.max(lips, py - move * left);
      }
      const top = Math.min(picture.height - 1, Math.floor(from));
      const next = Math.min(picture.height - 1, top + 1);
      const mix = from - top;
      const a = (top * picture.width + px) * 4;
      const b = (next * picture.width + px) * 4;
      const o = (j * area.width + i) * 4;
      // Darkest at the back of the mouth, with a hint of the upper teeth in a wide one.
      const depth = gap > 0 ? below / gap : 0;
      const teeth =
        shade && gap > half * 0.22 && depth < 0.34 && across < 0.62 ? 0.5 * (1 - across) : 0;
      const dark = [46 + 120 * teeth, 16 + 126 * teeth, 16 + 112 * teeth];
      for (let k = 0; k < 3; k++) {
        const skin = picture.data[a + k] * (1 - mix) + picture.data[b + k] * mix;
        out.data[o + k] = skin * (1 - shade) + dark[k] * shade;
      }
      out.data[o + 3] = 255;
    }
  }
}

/** A box around the lips as the AI gives it, [top, left, bottom, right] out of 1000, or null when it can't be right. */
export function readMouth(answer: string): Mouth | null {
  const n = /\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]/
    .exec(answer)
    ?.slice(1)
    .map(Number);
  if (!n) return null;
  const [top, left, bottom, right] = n.map((v) => v / 1000);
  const mouth = { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left };
  const likely =
    bottom > top &&
    bottom - top < mouth.width &&
    mouth.width > 0.05 &&
    mouth.width < 0.4 &&
    mouth.x > 0.2 &&
    mouth.x < 0.8 &&
    mouth.y > 0.25 &&
    mouth.y < 0.9;
  return likely ? mouth : null;
}
