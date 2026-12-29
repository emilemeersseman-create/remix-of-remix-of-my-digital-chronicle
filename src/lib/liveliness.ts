/** Small movements that make a still face seem alive. */
export interface Life {
  /** How far the lids are closed, from 0 to 1. */
  shut: number;
  /** Where the eyes look: a part of an eye's width, to the left (below 0) or right. */
  glance: number;
  /** The head: a turn in degrees, and a shift in parts of the picture. */
  turn: number;
  x: number;
  y: number;
}

const DOWN = 90;
const HOLD = 40;
const UP = 170;
const GLANCE = 0.075;

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** How far the lids are closed, a number of milliseconds after a blink began. */
export function blinkAt(ms: number): number {
  if (ms < 0 || ms > DOWN + HOLD + UP) return 0;
  return ms < DOWN + HOLD ? ease(ms / DOWN) : 1 - ease((ms - DOWN - HOLD) / UP);
}

/** Follows one face through time. Give it the time in milliseconds, and whether the face speaks. */
export function createLife(random: () => number = Math.random): (now: number, speaking: boolean) => Life {
  let blink = -Infinity;
  let nextBlink: number | undefined;
  let nextLook = 0;
  let aside = false;
  let from = 0;
  let to = 0;
  let turned = -Infinity;
  const phase = random() * 100;
  return (now, speaking) => {
    if (nextBlink === undefined) {
      nextBlink = now + 800 + random() * 1800;
      nextLook = now + 3500 + random() * 4000;
    }
    if (now >= nextBlink) {
      blink = now;
      // Now and then a second blink follows at once.
      nextBlink = now + (random() < 0.15 ? 420 : 2400 + random() * 3600);
    }
    if (now >= nextLook) {
      from = to;
      aside = !aside;
      to = aside ? (random() < 0.5 ? -1 : 1) * GLANCE * (0.6 + 0.4 * random()) : 0;
      turned = now;
      // People often blink when they look elsewhere.
      if (random() < 0.4) blink = now;
      nextLook = now + (aside ? 700 + random() * 1300 : 4500 + random() * 6000);
    }
    const t = now / 1000 + phase;
    const strength = speaking ? 1.5 : 1;
    return {
      shut: blinkAt(now - blink),
      glance: from + (to - from) * ease((now - turned) / 110),
      turn: strength * (0.45 * Math.sin(t * 0.53) + 0.25 * Math.sin(t * 1.17 + 1)),
      x: strength * (0.0032 * Math.sin(t * 0.41 + 2) + 0.0014 * Math.sin(t * 0.97)),
      y: strength * (0.0022 * Math.sin(t * 0.67) + 0.001 * Math.sin(t * 1.51 + 3)),
    };
  };
}
