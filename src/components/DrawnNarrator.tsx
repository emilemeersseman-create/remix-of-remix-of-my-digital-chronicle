import { useEffect, useRef, useState } from "react";
import { useMouth } from "@/hooks/use-mouth";

const LID = { open: "M-16 1 Q-3 -13 14 3 Q-2 -7 -16 1Z", shut: "M-16 1 Q-3 -13 14 3 Q0 11 -16 1Z" };
const LASH = { open: "M-19 -2 Q-4 -10 14 3", shut: "M-19 1 Q0 11 14 3" };

/** The shapes of the mouth, from closed (0) to wide open (1). */
function lips(open: number) {
  const o = open * 9;
  const up = o * 0.3;
  return {
    gap: `M143 239 Q160 ${243 - o * 0.4} 177 239 Q160 ${245 + o * 2} 143 239Z`,
    upper: `M139 238 C147 ${236 - up} 154 ${232 - up} 157 ${233 - up} Q160 ${236 - up} 163 ${233 - up} C166 ${232 - up} 173 ${236 - up} 181 238 Q160 ${244 - o * 0.4} 139 238Z`,
    lower: `M140 238.5 Q160 ${245 + o * 2} 180 238.5 Q160 ${262 + o * 2} 140 238.5Z`,
    shine: `M152 ${247 + o} Q159 ${249 + o} 166 ${247 + o}`,
  };
}
const closed = lips(0);

/** The narrator the app draws itself. She is invented. */
export function DrawnNarrator() {
  const gap = useRef<SVGPathElement>(null);
  const upper = useRef<SVGPathElement>(null);
  const lower = useRef<SVGPathElement>(null);
  const shine = useRef<SVGPathElement>(null);
  const [blink, setBlink] = useState(false);

  useMouth((open) => {
    const shape = lips(open);
    gap.current?.setAttribute("d", shape.gap);
    upper.current?.setAttribute("d", shape.upper);
    lower.current?.setAttribute("d", shape.lower);
    shine.current?.setAttribute("d", shape.shine);
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = setTimeout(function next() {
      setBlink(true);
      timer = setTimeout(() => {
        setBlink(false);
        timer = setTimeout(next, 2800 + Math.random() * 3200);
      }, 130);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <svg
      viewBox="0 0 320 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="block h-full w-full"
    >
      <defs>
        <radialGradient id="narrator-blush">
          <stop offset="0" stopColor="#d9785a" stopOpacity="0.4" />
          <stop offset="1" stopColor="#d9785a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="narrator-dusk" cx="0.3" cy="0.45" r="0.75">
          <stop offset="0" stopColor="#5b3d1c" />
          <stop offset="0.55" stopColor="#241910" />
          <stop offset="1" stopColor="#0d0b09" />
        </radialGradient>
        <linearGradient id="narrator-skin" x1="0" x2="1" y1="0.2" y2="0.5">
          <stop offset="0" stopColor="#f0c79c" />
          <stop offset="0.45" stopColor="#d9a478" />
          <stop offset="0.75" stopColor="#8f5c40" />
          <stop offset="1" stopColor="#4d2f24" />
        </linearGradient>
        <linearGradient id="narrator-neck" x1="0" x2="1">
          <stop offset="0" stopColor="#b98058" />
          <stop offset="0.6" stopColor="#6d432f" />
          <stop offset="1" stopColor="#3a231b" />
        </linearGradient>
        <linearGradient id="narrator-hair" x1="0" x2="1">
          <stop offset="0" stopColor="#6b3b20" />
          <stop offset="0.35" stopColor="#3a2015" />
          <stop offset="1" stopColor="#17100c" />
        </linearGradient>
        <linearGradient id="narrator-gold" x1="0" x2="1" y1="0" y2="0.6">
          <stop offset="0" stopColor="#f8dfa0" />
          <stop offset="0.5" stopColor="#c8923a" />
          <stop offset="1" stopColor="#5e3f17" />
        </linearGradient>
        <linearGradient id="narrator-cloth" x1="0" x2="1">
          <stop offset="0" stopColor="#4a1f22" />
          <stop offset="1" stopColor="#170d0d" />
        </linearGradient>
      </defs>
      <rect width="320" height="400" fill="url(#narrator-dusk)" />
      <path
        d="M158 58 C96 54 74 104 78 164 C80 206 58 232 64 276 C68 306 92 318 112 308 L212 308 C236 318 256 298 254 268 C252 236 238 208 240 164 C242 100 214 60 158 58Z"
        fill="url(#narrator-hair)"
      />
      <path
        d="M136 244 L134 308 C120 326 84 332 62 344 L62 400 L258 400 L258 344 C236 332 200 326 186 308 L184 244Z"
        fill="url(#narrator-neck)"
      />
      <path
        d="M134 262 C144 280 172 284 185 262 L186 300 C168 306 146 296 134 262Z"
        fill="#3a2018"
        opacity="0.55"
      />
      <path
        d="M20 400 C24 354 58 342 96 330 L130 314 C140 330 180 330 190 314 L224 330 C262 342 296 354 300 400Z"
        fill="url(#narrator-cloth)"
      />
      <path
        d="M130 314 C140 330 180 330 190 314 L193 322 C182 340 138 340 127 322Z"
        fill="url(#narrator-gold)"
      />
      <ellipse cx="160" cy="344" rx="9" ry="11" fill="url(#narrator-gold)" />
      <ellipse cx="160" cy="344" rx="5" ry="7" fill="#7c1f24" />
      <path
        d="M106 158 C104 190 108 216 120 238 C131 258 146 274 160 276 C174 274 189 258 200 238 C212 216 216 190 214 158 C212 116 192 92 160 92 C128 92 108 116 106 158Z"
        fill="url(#narrator-skin)"
      />
      <ellipse cx="126" cy="212" rx="20" ry="14" fill="url(#narrator-blush)" />
      <g transform="translate(134 178) scale(1 1)">
        <path d="M-16 1 Q-3 -11 14 3 Q0 10 -16 1Z" fill="#efe2d0" />
        <circle cx="-1" cy="0" r="6.6" fill="#5a3a1e" />
        <circle cx="-1" cy="0" r="3.2" fill="#140c08" />
        <circle cx="-3" cy="-2.5" r="1.6" fill="#fff3dc" />
        <path d={blink ? LID.shut : LID.open} fill="#c98f66" />
        <path
          d={blink ? LASH.shut : LASH.open}
          fill="none"
          stroke="#1a0f0b"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M-15 -8 Q-2 -17 13 -6"
          fill="none"
          stroke="#7a4a34"
          strokeWidth="1.3"
          opacity="0.8"
        />
      </g>
      <g transform="translate(187 178) scale(-1 1)">
        <path d="M-16 1 Q-3 -11 14 3 Q0 10 -16 1Z" fill="#b79c86" />
        <circle cx="-1" cy="0" r="6.6" fill="#5a3a1e" />
        <circle cx="-1" cy="0" r="3.2" fill="#140c08" />
        <circle cx="1" cy="-2.5" r="1.6" fill="#fff3dc" />
        <path d={blink ? LID.shut : LID.open} fill="#7b4d38" />
        <path
          d={blink ? LASH.shut : LASH.open}
          fill="none"
          stroke="#1a0f0b"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M-15 -8 Q-2 -17 13 -6"
          fill="none"
          stroke="#7a4a34"
          strokeWidth="1.3"
          opacity="0.8"
        />
      </g>
      <path
        transform="translate(133 158) scale(1 1)"
        d="M-19 5 C-10 -5 2 -6 15 0 C4 -2 -8 -1 -19 5Z"
        fill="#2c1810"
        stroke="#2c1810"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        transform="translate(188 158) scale(-1 1)"
        d="M-19 5 C-10 -5 2 -6 15 0 C4 -2 -8 -1 -19 5Z"
        fill="#2c1810"
        stroke="#2c1810"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M164 172 C166 192 173 206 172 214 C170 220 163 222 159 221"
        fill="none"
        stroke="#7a4a34"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M150 217 Q153 221 157 220"
        fill="none"
        stroke="#8a563c"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M163 176 C166 192 173 206 172 214 C178 212 180 208 177 202 C173 192 170 184 169 174Z"
        fill="#5b3526"
        opacity="0.3"
      />
      <path ref={gap} d={closed.gap} fill="#2a0f0e" />
      <path ref={upper} d={closed.upper} fill="#a2453c" />
      <path ref={lower} d={closed.lower} fill="#bb5a4c" />
      <path
        ref={shine}
        d={closed.shine}
        fill="none"
        stroke="#e39a83"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M184 84 C150 86 120 112 112 146 C104 178 104 206 94 232 C86 254 70 262 66 288 C52 250 70 214 72 172 C72 104 112 52 170 60 C186 64 190 74 184 84Z"
        fill="url(#narrator-hair)"
      />
      <path
        d="M184 84 C204 98 214 126 216 156 C218 190 216 214 226 238 C234 258 248 264 250 290 C264 252 246 216 246 170 C246 104 216 60 172 60 C166 70 172 80 184 84Z"
        fill="#1d120d"
      />
      <g fill="none" stroke="#b0693a" strokeWidth="1.5" strokeLinecap="round" opacity="0.6">
        <path d="M168 70 C124 76 92 112 88 166 C86 206 74 226 70 258" />
        <path d="M174 78 C134 86 106 118 100 164 C97 198 92 220 80 246" />
        <path d="M156 64 C112 68 82 106 80 160" />
      </g>
      <circle cx="103" cy="222" r="4.5" fill="url(#narrator-gold)" />
      <path d="M103 227 L99 243 L107 243Z" fill="url(#narrator-gold)" />
    </svg>
  );
}
