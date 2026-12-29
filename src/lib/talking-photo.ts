export type Point = [x: number, y: number];

/** The edges of the eyelids, from corner to corner. */
export interface Eye {
  upper: Point[];
  lower: Point[];
}

/** Where the lips are in a picture. All three are fractions of its width and height. */
export interface Mouth {
  /** The middle of the line between the lips. */
  x: number;
  y: number;
  /** From one corner of the mouth to the other. */
  width: number;
  /** Points on the line between the lips, when they were measured. */
  line?: Point[];
  /** The eyes, for blinking. Empty when they can't be found; missing when nobody looked yet. */
  eyes?: Eye[];
}

/** Where the lips usually are in a portrait. Used when the AI could not find them. */
export const USUAL_MOUTH: Mouth = { x: 0.5, y: 0.6, width: 0.15 };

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

/** The widest opening, as a part of the mouth's width. Speech needs far less than a shout. */
const WIDEST = 0.19;
/** The upper lip rises a little while the lower one drops. */
const UPPER = 0.16;

/** The part of the picture that moves: the lips, the chin and a little of the cheeks. */
export function movingArea(mouth: Mouth, width: number, height: number): Area {
  const w = mouth.width * width;
  const x = Math.max(0, Math.floor(mouth.x * width - w));
  const y = Math.max(0, Math.floor(mouth.y * height - w * 0.6));
  return {
    x,
    y,
    width: Math.max(1, Math.min(width, Math.ceil(mouth.x * width + w)) - x),
    height: Math.max(1, Math.min(height, Math.ceil(mouth.y * height + w * 1.7)) - y),
  };
}

const clamp = (t: number, low = 0, high = 1) => Math.min(high, Math.max(low, t));
const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};

/** The height of a line of points at `x`, going on level past its ends. */
function heightAt(points: Point[], x: number): number {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < x) i++;
  const [a, b] = [points[i - 1], points[i]];
  return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0] || 1));
}

/** The part of the picture that moves with an eye: the eye itself and the lid above it. */
export function eyeArea(eye: Eye, width: number, height: number): Area {
  const xs = eye.upper.map((p) => p[0] * width);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const wide = right - left;
  const x = Math.max(0, Math.floor(left));
  const y = Math.max(0, Math.floor(Math.min(...eye.upper.map((p) => p[1] * height)) - wide * LID));
  const bottom = Math.max(...eye.lower.map((p) => p[1] * height)) + wide * 0.08;
  return {
    x,
    y,
    width: Math.max(1, Math.min(width, Math.ceil(right)) - x),
    height: Math.max(1, Math.min(height, Math.ceil(bottom)) - y),
  };
}

/** How much skin above the eye stretches when the lid comes down, as a part of the eye's width. */
const LID = 0.3;

/**
 * Draw an eye with the lid closed by `shut` (0 to 1) and the look turned aside
 * by `glance` (a part of the eye's width). The upper lid comes down with its
 * lashes, as real ones do. `out` has the size of the area.
 */
export function drawEye(
  { data, width: W, height: H }: Pixels,
  out: Pixels,
  area: Area,
  eye: Eye,
  shut: number,
  glance: number,
): void {
  const left = eye.upper[0][0] * W;
  const right = eye.upper[eye.upper.length - 1][0] * W;
  const wide = Math.max(1, right - left);
  const middle = (left + right) / 2;
  for (let i = 0; i < area.width; i++) {
    const px = area.x + i;
    const v = clamp((px + 0.5 - middle) / (wide / 2), -1, 1);
    const open = heightAt(eye.upper, (px + 0.5) / W) * H;
    const under = Math.max(open, heightAt(eye.lower, (px + 0.5) / W) * H);
    const lash = open + wide * 0.025;
    const above = open - wide * LID * (1 - 0.6 * v * v);
    const lashes = Math.min(wide * 0.11, (lash - above) * 0.5);
    const edge = lash + (under - open) * clamp(shut);
    const side = glance * wide * (1 - v * v);
    for (let j = 0; j < area.height; j++) {
      const py = area.y + j;
      const y = py + 0.5;
      let fromX = px;
      let fromY = py;
      if (shut > 0 && y > above && y < edge) {
        // The lashes keep their size and only the skin above them stretches.
        fromY =
          (y > edge - lashes
            ? y - edge + lash
            : above + ((y - above) * (lash - lashes - above)) / (edge - lashes - above)) - 0.5;
      } else if (y > open && y < under) {
        fromX = px - side;
      }
      const x0 = clamp(Math.floor(fromX), 0, W - 1);
      const y0 = clamp(Math.floor(fromY), 0, H - 1);
      const x1 = Math.min(W - 1, x0 + 1);
      const y1 = Math.min(H - 1, y0 + 1);
      const mx = clamp(fromX - x0);
      const my = clamp(fromY - y0);
      const o = (j * area.width + i) * 4;
      for (let k = 0; k < 3; k++) {
        const a = data[(y0 * W + x0) * 4 + k] * (1 - mx) + data[(y0 * W + x1) * 4 + k] * mx;
        const b = data[(y1 * W + x0) * 4 + k] * (1 - mx) + data[(y1 * W + x1) * 4 + k] * mx;
        out.data[o + k] = a * (1 - my) + b * my;
      }
      out.data[o + 3] = 255;
    }
  }
}

/** The oval around the head, in fractions of the picture, from the places of the eyes and the mouth. */
export function headOval(mouth: Mouth): { x: number; y: number; rx: number; ry: number } {
  const eyes = (mouth.eyes ?? []).flatMap((e) => e.upper);
  if (eyes.length === 0)
    return { x: mouth.x, y: mouth.y - mouth.width, rx: mouth.width * 2, ry: mouth.width * 2.7 };
  const x = eyes.reduce((n, p) => n + p[0], 0) / eyes.length;
  const y = eyes.reduce((n, p) => n + p[1], 0) / eyes.length;
  const far = Math.max(0.05, mouth.y - y);
  return { x, y: y + far * 0.15, rx: far * 1.75, ry: far * 2.35 };
}

/** What the app found out about the lips in one picture. */
export interface Lips {
  /** In pixels: the middle of the mouth, and from there to a corner. */
  cx: number;
  half: number;
  /** For each column of the moving area, the height of the line between the lips. */
  seam: Float32Array;
  /** For each column of the moving area, how much light falls there, around 1. */
  glow: Float32Array;
  /** The colours inside the mouth, taken from the lips so they fit the light. */
  dark: number[];
  teeth: number[];
  tongue: number[];
}

/**
 * Follow the line between the lips. It is the thin dark line near the marked
 * place, and it is hardly ever straight: in a smile the corners go up.
 */
export function findLips(picture: Pixels, area: Area, mouth: Mouth): Lips {
  const { width: W, height: H, data } = picture;
  const cx = mouth.x * W;
  const cy = mouth.y * H;
  const half = (mouth.width * W) / 2;
  const left = clamp(Math.round(cx - half * 0.94), 0, W - 1);
  const right = clamp(Math.round(cx + half * 0.94), left, W - 1);
  // Measured points leave little to search for. A mark put there by hand can be further off.
  const measured = mouth.line && mouth.line.length > 1 ? mouth.line : null;
  const guide = (x: number) => (measured ? heightAt(measured, x / W) * H : cy);
  const heights = measured ? measured.map((p) => p[1] * H) : [cy];
  const reach = Math.max(2, Math.round(half * (measured ? 0.12 : 0.36)));
  const top = clamp(Math.round(Math.min(...heights)) - reach, 0, H - 1);
  const rows = clamp(Math.round(Math.max(...heights)) + reach, top, H - 1) - top + 1;
  const columns = right - left + 1;

  const light = (x: number, y: number) => {
    const o = (clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)) * 4;
    return data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11;
  };
  const row = (x: number, y: number) => (light(x - 1, y) + light(x, y) * 2 + light(x + 1, y)) / 4;
  const step = Math.max(2, Math.round(half * 0.09));
  // How much darker a point is than the lips just above and below it.
  const cost = (x: number, y: number) => {
    const here = (row(x, y - 1) + row(x, y) * 2 + row(x, y + 1)) / 4;
    const around = Math.min(row(x, y - step), row(x, y + step));
    const mean = (row(x, y - step) + row(x, y + step)) / 2;
    const off = (y - guide(x)) / reach;
    return (here - (around + mean) / 2) / (mean + 25) + 0.05 * off * off;
  };

  // The cheapest path from corner to corner that never jumps.
  const paid = new Float32Array(columns * rows);
  const came = new Int8Array(columns * rows);
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      let best = i === 0 ? 0 : Infinity;
      if (i > 0)
        for (let d = -1; d <= 1; d++) {
          if (j + d < 0 || j + d >= rows) continue;
          const sum = paid[(i - 1) * rows + j + d] + Math.abs(d) * 0.03;
          if (sum < best) {
            best = sum;
            came[i * rows + j] = d;
          }
        }
      paid[i * rows + j] = best + cost(left + i, top + j);
    }
  const path = new Float32Array(columns);
  let j = 0;
  for (let k = 1; k < rows; k++)
    if (paid[(columns - 1) * rows + k] < paid[(columns - 1) * rows + j]) j = k;
  for (let i = columns - 1; i >= 0; i--) {
    path[i] = top + j + 0.5;
    j += came[i * rows + j];
  }

  const soft = Math.max(1, Math.round(half * 0.1));
  const seam = new Float32Array(area.width);
  for (let i = 0; i < area.width; i++) {
    let sum = 0;
    let count = 0;
    for (let d = -soft; d <= soft; d++) {
      const weight = soft + 1 - Math.abs(d);
      sum += path[clamp(area.x + i + d - left, 0, columns - 1)] * weight;
      count += weight;
    }
    seam[i] = sum / count;
  }

  // The lips themselves say how much light falls on the mouth.
  const lip = [0, 0, 0];
  let n = 0;
  for (let i = Math.floor(columns * 0.25); i < columns * 0.75; i++)
    for (const d of [-step, step]) {
      const o = (clamp(Math.round(path[i] + d), 0, H - 1) * W + left + i) * 4;
      for (let k = 0; k < 3; k++) lip[k] += data[o + k];
      n++;
    }
  const mean = lip.map((v) => v / n);
  const bright = (mean[0] + mean[1] + mean[2]) / 3;
  const near = Math.max(2, Math.round(half * 0.25));
  const glow = new Float32Array(area.width);
  for (let i = 0; i < area.width; i++) {
    let sum = 0;
    for (let d = -near; d <= near; d++)
      sum += light(area.x + i + d, Math.round(seam[i]) + step * 2);
    glow[i] = clamp(sum / (near * 2 + 1) / (bright + 1), 0.45, 1.25);
  }
  return {
    cx,
    half,
    seam,
    glow,
    dark: [mean[0] * 0.2, mean[1] * 0.13, mean[2] * 0.13],
    teeth: [bright * 1.62, bright * 1.27, bright * 0.95],
    tongue: [mean[0] * 0.62, mean[1] * 0.42, mean[2] * 0.42],
  };
}

/**
 * Draw the moving area with the mouth opened by `amount` (0 to 1). The lips
 * part along their own line, the chin follows, and the gap shows the inside of
 * the mouth: dark, with the edge of the upper teeth in the shadow of the lip.
 * `out` has the size of the area.
 */
export function openMouth(
  picture: Pixels,
  out: Pixels,
  area: Area,
  lips: Lips,
  amount: number,
): void {
  const { width: W, height: H, data } = picture;
  const { cx, half, seam, glow, dark, teeth, tongue } = lips;
  const wide = half * 2;
  const drop = clamp(amount) * wide * WIDEST;
  const edge = Math.max(0.8, half * 0.03);

  for (let i = 0; i < area.width; i++) {
    const px = area.x + i;
    const across = Math.abs(px + 0.5 - cx) / half;
    // The lips part between the corners and stay together at them.
    const u = Math.min(1, across / 0.82);
    const gap = drop * Math.pow(1 - u * u, 1.25);
    const up = gap * UPPER;
    const down = gap - up;
    const jaw = drop * 0.62 * (1 - smooth((across - 0.35) / 1.5));
    const line = seam[i];

    for (let j = 0; j < area.height; j++) {
      const py = area.y + j;
      const o = (j * area.width + i) * 4;
      const from0 = (py * W + px) * 4;
      const y = py + 0.5 - line;
      let from = py;
      let inside = 0;
      if (drop > 0) {
        if (y > -up && y < down) {
          inside = smooth(Math.min(y + up, down - y) / edge + 0.15);
          from = y + up < down - y ? line - 0.5 : line + 0.5;
        } else if (y >= down) {
          // The lower lip moves as a whole; further down it blends into the jaw, and that into the neck.
          const below = (y - down) / wide;
          const move = down + (jaw - down) * smooth(below / 0.55);
          from = Math.max(line, py - move * (1 - smooth((below - 0.45) / 0.95)));
        } else {
          from = Math.min(line, py + up * (1 - smooth((-y - up) / (wide * 0.3))));
        }
      }
      if (from === py && inside === 0) {
        for (let k = 0; k < 3; k++) out.data[o + k] = data[from0 + k];
        out.data[o + 3] = 255;
        continue;
      }
      const topRow = clamp(Math.floor(from), 0, H - 1);
      const mix = clamp(from - topRow);
      const a = (topRow * W + px) * 4;
      const b = (Math.min(H - 1, topRow + 1) * W + px) * 4;

      let bite = 0;
      let lick = 0;
      if (inside > 0) {
        // Teeth: a soft edge under the upper lip, gone towards the corners.
        const size = wide * 0.085 * (1 - 0.45 * u * u);
        const deep = y + up;
        bite =
          smooth((size - deep) / (edge * 1.6)) *
          smooth(deep / (size * 0.9) + 0.25) *
          (1 - smooth((u - 0.35) / 0.4)) *
          smooth((gap / wide - 0.035) / 0.05) *
          0.72;
        lick = smooth(1 - (down - y) / (wide * 0.07)) * (1 - smooth(u / 0.7)) * 0.7;
      }
      for (let k = 0; k < 3; k++) {
        const skin = data[a + k] * (1 - mix) + data[b + k] * mix;
        let hole = dark[k];
        hole += (tongue[k] - hole) * lick;
        hole += (teeth[k] * glow[i] - hole) * bite;
        out.data[o + k] = skin + (hole - skin) * inside;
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
