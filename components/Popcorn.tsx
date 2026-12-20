"use client";
import { useMemo, useRef } from "react";
import { LABELS } from "./ui";

// Popcorn heap: 10 layers, one per half-star. Deterministic so it doesn't jump around.
function useKernels() {
  return useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const layers: { x: number; y: number; r: number; rot: number }[][] = [];
    for (let k = 1; k <= 10; k++) {
      const y = 116 - k * 8.5;
      const half = Math.max(12, 74 - k * k * 0.6);
      const n = Math.max(2, Math.round((half * 2) / 19));
      const layer = [];
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1);
        layer.push({
          x: 120 - half + t * half * 2 + (rnd() - 0.5) * 8,
          y: y + (rnd() - 0.5) * 6 + Math.pow(Math.abs(t - 0.5) * 2, 2) * 8,
          r: 8.5 + rnd() * 3,
          rot: rnd() * 360,
        });
      }
      layers.push(layer);
    }
    return layers;
  }, []);
}

function Kernel({ x, y, r, rot, delay }: { x: number; y: number; r: number; rot: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <g className="kernel" style={{ animationDelay: `${delay}ms` }}>
        <circle cx={-r * 0.45} cy={0} r={r * 0.62} fill="#fff6dc" />
        <circle cx={r * 0.4} cy={-r * 0.15} r={r * 0.58} fill="#fffaf0" />
        <circle cx={0} cy={r * 0.42} r={r * 0.55} fill="#f8e7b8" />
        <circle cx={r * 0.1} cy={-r * 0.1} r={r * 0.18} fill="#e9b949" opacity=".55" />
      </g>
    </g>
  );
}

export function PopcornMeter({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const layers = useKernels();
  const v = value ?? 0;
  const filled = Math.round(v * 2);
  const last = useRef(v);
  const set = (n: number) => {
    const next = Math.max(0.5, Math.min(5, Math.round(n * 2) / 2));
    if (next !== last.current) {
      last.current = next;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(next === 5 ? [12, 30, 18] : 8);
      onChange(next);
    }
  };
  // Drag up/down on the bucket to fill it.
  const drag = useRef<{ y: number; v: number } | null>(null);

  return (
    <div className="popcorn">
      <svg
        viewBox="0 0 240 240"
        className={`bucket ${v === 5 ? "full" : ""}`}
        role="img"
        aria-label={value ? `${value} out of 5` : "Not scored yet"}
        onPointerDown={(e) => {
          drag.current = { y: e.clientY, v: v || 0.5 };
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          if (!value) set(0.5);
        }}
        onPointerMove={(e) => drag.current && set(drag.current.v + (drag.current.y - e.clientY) / 22)}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <defs>
          <clipPath id="bucket-front">
            <path d="M44 112 L196 112 L176 234 L64 234 Z" />
          </clipPath>
        </defs>
        {/* heap */}
        {layers.slice(0, filled).map((layer, k) =>
          layer.map((p, i) => <Kernel key={`${k}-${i}`} {...p} delay={i * 35} />),
        )}
        {/* bucket */}
        <g clipPath="url(#bucket-front)">
          <rect x="40" y="110" width="160" height="130" fill="#f3e6c8" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${52 + i * 32} 110 L${68 + i * 32} 110 L${70 + i * 22} 240 L${58 + i * 22} 240 Z`} fill="#c0262f" />
          ))}
          <rect x="40" y="110" width="160" height="130" fill="url(#shade)" />
        </g>
        <linearGradient id="shade" x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".28" />
          <stop offset=".35" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".32" />
        </linearGradient>
        <rect x="40" y="106" width="160" height="10" rx="4" fill="#e7d6ad" />
        <text x="120" y="182" textAnchor="middle" className="bucket-num">
          {value ? (Number.isInteger(value) ? value : value.toFixed(1)) : "?"}
        </text>
      </svg>
      <input
        className="slider"
        type="range"
        min={0.5}
        max={5}
        step={0.5}
        value={v || 0.5}
        aria-label="Score out of 5"
        onChange={(e) => set(Number(e.target.value))}
        onPointerDown={() => !value && set(0.5)}
        style={{ ["--fill" as any]: `${((v || 0) / 5) * 100}%` }}
      />
      <div className="ticks" aria-hidden>
        <span>Don&apos;t bother</span>
        <span>Must watch</span>
      </div>
      <div className="verdict board-font">{value ? LABELS[value] : "Drag to fill the bucket"}</div>
    </div>
  );
}
