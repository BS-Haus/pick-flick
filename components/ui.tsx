"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export const LABELS: Record<number, string> = {
  0.5: "Skip it",
  1: "Don't bother",
  1.5: "Don't bother",
  2: "Meh",
  2.5: "Meh",
  3: "Worth a go",
  3.5: "Worth a go",
  4: "Really good",
  4.5: "Really good",
  5: "Must watch",
};

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Vintage one-sheet palettes: [background, mid, ink]
const PALETTES = [
  ["#b5361f", "#e9a23b", "#1b0f0a"],
  ["#1f4e5f", "#e8c37a", "#0d1a1f"],
  ["#2d2a5a", "#e46a4b", "#110f26"],
  ["#d8b04a", "#8c2a1c", "#2a1708"],
  ["#13463a", "#d9cfae", "#07211b"],
  ["#6b1c3a", "#f0a868", "#24060f"],
  ["#e6dcc5", "#c23b22", "#1a1a1a"],
  ["#20304f", "#d24e3e", "#0b1222"],
  ["#4a2c19", "#e3b55f", "#1b0e05"],
];

function art(title: string) {
  const h = hash(title);
  const [bg, mid, ink] = PALETTES[h % PALETTES.length];
  const v = (h >> 4) % 4;
  const angle = (h >> 8) % 360;
  if (v === 0) // sunburst
    return `repeating-conic-gradient(from ${angle}deg at 50% 70%, ${mid} 0 6deg, ${bg} 6deg 14deg), ${bg}`;
  if (v === 1) // big sun over horizon
    return `radial-gradient(circle at 50% ${40 + (h % 20)}%, ${mid} 0 22%, transparent 22.5%), linear-gradient(transparent 62%, ${ink} 62%), ${bg}`;
  if (v === 2) // diagonal bands
    return `repeating-linear-gradient(${angle}deg, ${bg} 0 26px, ${mid} 26px 34px), ${bg}`;
  return `radial-gradient(circle at 30% 30%, ${mid}, transparent 55%), radial-gradient(circle at 80% 90%, ${ink}, transparent 60%), ${bg}`;
}

export function Poster({
  title,
  year,
  kind,
  poster,
  size = "lg",
  className = "",
}: {
  title: string;
  year?: number | null;
  kind?: "movie" | "series";
  poster?: string | null;
  size?: "lg" | "sm";
  className?: string;
}) {
  if (poster)
    return (
      <div className={`poster ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt={title} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        {size === "lg" && kind && (
          <span className="chip" style={{ position: "absolute", top: 10, left: 10, zIndex: 2 }}>
            {kind === "series" ? "Series" : "Film"}
            {year ? ` · ${year}` : ""}
          </span>
        )}
      </div>
    );
  const fs = size === "sm" ? 11 : Math.max(26, Math.min(44, 300 / Math.max(6, title.length)));
  return (
    <div className={`poster ${className}`}>
      <div className="art" style={{ background: art(title) }} />
      {size === "lg" && <div className="bars" />}
      <div
        style={{
          position: "absolute",
          inset: size === "sm" ? "4px" : "14% 14px 12%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          zIndex: 2,
        }}
      >
        {size === "lg" && kind && (
          <span className="chip" style={{ alignSelf: "flex-start", marginBottom: "auto" }}>
            {kind === "series" ? "Series" : "Film"}
            {year ? ` · ${year}` : ""}
          </span>
        )}
        <div className="ptitle" style={{ fontSize: fs }}>
          {title}
        </div>
      </div>
    </div>
  );
}

/** Half-star display. */
export function StarRow({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span aria-label={`${value} out of 5`} style={{ display: "inline-flex", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        return <Star key={n} fill={fill} size={size} />;
      })}
    </span>
  );
}

function Star({ fill, size }: { fill: number; size: number }) {
  const id = `s${Math.round(fill * 100)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id={id}>
          <stop offset={`${fill * 100}%`} stopColor="var(--gold-2)" />
          <stop offset={`${fill * 100}%`} stopColor="rgba(243,230,200,.18)" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"
      />
    </svg>
  );
}

/** Tap a star; tap its left half for a half-star. */
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="stars-input" role="radiogroup" aria-label="Your score out of 5">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = value ? Math.max(0, Math.min(1, value - (n - 1))) : 0;
        return (
          <span key={n} style={{ position: "relative", display: "inline-block" }}>
            <Star fill={fill} size={46} />
            <button
              aria-label={`${n - 0.5} stars`}
              onClick={() => onChange(n - 0.5)}
              style={{ position: "absolute", inset: "0 50% 0 0", background: "none", border: 0 }}
            />
            <button
              aria-label={`${n} stars`}
              onClick={() => onChange(n)}
              style={{ position: "absolute", inset: "0 0 0 50%", background: "none", border: 0 }}
            />
          </span>
        );
      })}
    </div>
  );
}

/** iPod-style Cover Flow. Swipe, drag, arrow keys, or tap a side cover. */
export function CoverFlow<T extends { id: string; title: string; year?: number | null; kind?: "movie" | "series"; poster?: string | null }>({
  items,
  index,
  onIndex,
  badge,
  spinning,
}: {
  items: T[];
  index: number;
  onIndex: (i: number) => void;
  badge?: (item: T, i: number) => React.ReactNode;
  spinning?: boolean;
}) {
  const start = useRef<{ x: number; i: number } | null>(null);
  const [drag, setDrag] = useState(0);
  const clamp = useCallback((i: number) => Math.max(0, Math.min(items.length - 1, i)), [items.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea")) return;
      if (e.key === "ArrowLeft") onIndex(clamp(index - 1));
      if (e.key === "ArrowRight") onIndex(clamp(index + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onIndex, clamp]);

  const pos = index - drag / 110;

  return (
    <>
      <div
        className={`flow ${spinning ? "spin" : ""}`}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, i: index };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => start.current && setDrag(e.clientX - start.current.x)}
        onPointerUp={(e) => {
          if (!start.current) return;
          const dx = e.clientX - start.current.x;
          start.current = null;
          setDrag(0);
          if (Math.abs(dx) > 12) onIndex(clamp(Math.round(index - dx / 110)));
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrag(0);
        }}
      >
        {items.map((it, i) => {
          const off = i - pos;
          if (Math.abs(off) > 5) return null;
          const a = Math.abs(off);
          const side = Math.sign(off);
          const x = a < 1 ? off * 120 : side * (120 + (a - 1) * 46);
          const rot = a < 1 ? -off * 60 : -side * 60;
          const z = a < 1 ? 80 - a * 140 : -60 - a * 10;
          return (
            <div
              key={it.id}
              className="slot"
              style={{
                transform: `translateX(${x}px) translateZ(${z}px) rotateY(${rot}deg)`,
                zIndex: 100 - Math.round(a * 10),
                filter: a > 0.5 ? `brightness(${1 - Math.min(0.55, a * 0.18)})` : undefined,
                transition: drag ? "none" : undefined,
              }}
              onClick={() => i !== index && onIndex(i)}
            >
              {badge?.(it, i)}
              <Poster title={it.title} year={it.year} kind={it.kind} poster={it.poster} />
              <div className="reflect">
                <Poster title={it.title} kind={it.kind} poster={it.poster} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="flow-nav">
        <button className="arrow" aria-label="Previous" onClick={() => onIndex(clamp(index - 1))} disabled={index === 0}>
          ‹
        </button>
        <span className="count">
          {items.length ? index + 1 : 0} / {items.length}
        </span>
        <button
          className="arrow"
          aria-label="Next"
          onClick={() => onIndex(clamp(index + 1))}
          disabled={index >= items.length - 1}
        >
          ›
        </button>
      </div>
    </>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 2400);
  }, []);
  return { toast: msg ? <div className="toast">{msg}</div> : null, show };
}

export async function api<T = any>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.needsConfirm) throw new Error(data.error || "Something went wrong.");
  return data;
}

export const imdbUrl = (title: string, year?: number | null) =>
  `https://www.imdb.com/find/?q=${encodeURIComponent(year ? `${title} ${year}` : title)}`;
