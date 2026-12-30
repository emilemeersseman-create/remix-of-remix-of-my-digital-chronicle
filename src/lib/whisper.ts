// Turns speech into a whisper: the shape of the mouth stays, the tone of the
// vocal cords is replaced by breath. Works piece by piece while the voice is
// still being made, so that nothing has to wait.

const FRAME = 512; // 21 ms at 24 kHz
const HOP = FRAME / 2;
const ORDER = 24;
/** Low sounds are weak in a real whisper. */
const TILT = 0.85;
const LOUDNESS = 1.8;

const WINDOW = Float32Array.from({ length: FRAME }, (_, i) =>
  Math.sin((Math.PI * (i + 0.5)) / FRAME),
);

/** The filter that describes the mouth in one frame, and how strong the sound going into it is. */
function mouthShape(frame: Float32Array): { filter: Float64Array; gain: number } {
  const r = new Float64Array(ORDER + 1);
  for (let lag = 0; lag <= ORDER; lag++)
    for (let i = lag; i < FRAME; i++) r[lag] += frame[i] * frame[i - lag];
  const a = new Float64Array(ORDER + 1);
  a[0] = 1;
  let error = r[0] * 1.0001 + 1e-9;
  for (let i = 1; i <= ORDER; i++) {
    let sum = r[i];
    for (let j = 1; j < i; j++) sum += a[j] * r[i - j];
    const k = -sum / error;
    const old = a.slice();
    for (let j = 1; j < i; j++) a[j] = old[j] + k * old[i - j];
    a[i] = k;
    error *= 1 - k * k;
  }
  return { filter: a, gain: Math.sqrt(Math.max(error, 0) / FRAME) };
}

/** Takes samples as they come and gives whispered ones back. Call `end` for the last of them. */
export function whisperer(random: () => number = Math.random) {
  // Half a frame of silence first, so the beginning is covered twice like the rest.
  let input = new Float32Array(HOP);
  const tail = new Float32Array(HOP);
  let first = true;
  let before = 0;

  function push(samples: Float32Array): Float32Array<ArrayBuffer> {
    // Lifting the high sounds first makes the shape more exact; it is only partly undone.
    const all = new Float32Array(input.length + samples.length);
    all.set(input);
    for (let i = 0; i < samples.length; i++) {
      all[input.length + i] = samples[i] - TILT * before;
      before = samples[i];
    }
    const frames = Math.max(0, Math.floor((all.length - FRAME) / HOP) + 1);
    const out = new Float32Array(frames * HOP);
    for (let f = 0; f < frames; f++) {
      const frame = all.slice(f * HOP, f * HOP + FRAME).map((x, i) => x * WINDOW[i]);
      const { filter, gain } = mouthShape(frame);
      const made = new Float64Array(FRAME);
      for (let i = 0; i < FRAME; i++) {
        // Even noise of strength 1, a little warmth back, through the mouth.
        let x = (random() * 2 - 1) * Math.sqrt(3) * gain * Math.SQRT2;
        for (let j = 1; j <= ORDER && j <= i; j++) x -= filter[j] * made[i - j];
        made[i] = x;
      }
      for (let i = 0; i < HOP; i++) {
        out[f * HOP + i] = Math.max(-1, Math.min(1, (tail[i] + made[i] * WINDOW[i]) * LOUDNESS));
        tail[i] = made[i + HOP] * WINDOW[i + HOP];
      }
    }
    input = all.slice(frames * HOP);
    if (!first || frames === 0) return out;
    first = false;
    return out.slice(HOP);
  }
  return { push, end: () => push(new Float32Array(FRAME)) };
}
