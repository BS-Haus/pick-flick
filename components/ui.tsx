"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Body, Tracker, WEIGHTY, tick } from "@/lib/spring";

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

// Fallback artwork when there's no poster: a quiet two-tone gradient, never a costume.
const TONES = [
  ["#2a0b0f", "#6e1420"],
  ["#0f1a2a", "#28456e"],
  ["#1d1428", "#4a2f6b"],
  ["#10201a", "#2a5a46"],
  ["#2a1d0c", "#7a5420"],
  ["#1a1a1d", "#3c3c44"],
];

export function Poster({
  title,
  poster,
  size = "sm",
  className = "",
}: {
  title: string;
  poster?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [a, b] = TONES[hash(title) % TONES.length];
  const fs = size === "sm" ? 8 : size === "md" ? 14 : 22;
  return (
    <div className={`art ${size} ${className}`} style={poster ? undefined : { background: `linear-gradient(160deg, ${b}, ${a})` }}>
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt={title} draggable={false} loading="lazy" />
      ) : (
        <div className="gen" style={{ fontSize: fs }}>{title}</div>
      )}
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  return <div className="avatar" aria-hidden>{name.trim()[0]?.toUpperCase() ?? "?"}</div>;
}

export function Ticket({ value, label, stamp }: { value: React.ReactNode; label: React.ReactNode; stamp?: boolean }) {
  return (
    <div className={`ticket ${stamp ? "stamp" : ""}`}>
      <span className="big">{value}</span>
      <span className="lbl">{label}</span>
    </div>
  );
}

/** Half-star display. */
export function StarRow({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span aria-label={`${value} out of 5`} style={{ display: "inline-flex", gap: 1, verticalAlign: "-2px" }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} fill={Math.max(0, Math.min(1, value - (n - 1)))} size={size} />
      ))}
    </span>
  );
}

function Star({ fill, size }: { fill: number; size: number }) {
  const id = `s${Math.round(fill * 100)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id={id}>
          <stop offset={`${fill * 100}%`} stopColor="var(--accent)" />
          <stop offset={`${fill * 100}%`} stopColor="rgba(255,255,255,.16)" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z" />
    </svg>
  );
}

/** Tap a star; tap its left half for a half-star. */
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Your score out of 5" style={{ display: "flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = value ? Math.max(0, Math.min(1, value - (n - 1))) : 0;
        return (
          <span key={n} style={{ position: "relative", display: "inline-block" }}>
            <Star fill={fill} size={40} />
            <button aria-label={`${n - 0.5} stars`} onClick={() => { tick(); onChange(n - 0.5); }} style={{ position: "absolute", inset: "0 50% 0 0", background: "none", border: 0 }} />
            <button aria-label={`${n} stars`} onClick={() => { tick(); onChange(n); }} style={{ position: "absolute", inset: "0 0 0 50%", background: "none", border: 0 }} />
          </span>
        );
      })}
    </div>
  );
}

/** A list row: rank, artwork, title + meta, trailing slot. */
export function TitleRow({
  rank,
  title,
  poster,
  meta,
  trailing,
  onClick,
  highlight,
}: {
  rank?: React.ReactNode;
  title: string;
  poster?: string | null;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  highlight?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`row-item ${highlight ? "hl" : ""}`} onClick={onClick} style={rank === undefined ? { gridTemplateColumns: "auto 1fr auto" } : undefined}>
      {rank !== undefined && <span className="rank">{rank}</span>}
      <Poster title={title} poster={poster} />
      <span className="meta">
        <b>{title}</b>
        {meta && <span>{meta}</span>}
      </span>
      <span>{trailing ?? (onClick ? <span className="faint">›</span> : null)}</span>
    </Tag>
  );
}

/**
 * Bottom sheet on a spring. It rises on mount; drag the top strip and it follows the
 * finger 1:1; let go and it carries your flick. It closes when it would coast past 40%
 * of its height (x + v·m/c), otherwise springs home. Escape and the backdrop close it.
 */
export function Sheet({ title, onClose, children }: { title?: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const body = useRef<Body | null>(null);
  const drag = useRef<{ y0: number; x0: number } | null>(null);
  const track = useRef(new Tracker());
  const closing = useRef(false);
  const h = () => sheet.current?.offsetHeight || 600;

  useLayoutEffect(() => {
    const paint = (x: number) => {
      if (sheet.current) sheet.current.style.transform = `translateY(${x}px)`;
      if (bg.current) bg.current.style.backgroundColor = `rgba(0,0,0,${(0.6 * Math.max(0, Math.min(1, 1 - x / h()))).toFixed(3)})`;
    };
    body.current = new Body(h(), WEIGHTY, paint);
    paint(h());
    body.current.to(0);
    return () => body.current?.stop();
  }, []);

  const close = useCallback(
    (v = 0) => {
      if (closing.current) return;
      closing.current = true;
      const b = body.current;
      if (!b) return onClose();
      b.onRest = onClose;
      b.to(h() + 24, Math.max(v, 0));
    },
    [onClose],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  function release(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    const b = body.current;
    if (!d || !b) return;
    const v = track.current.velocity(e.timeStamp);
    if (b.projected(v) > h() * 0.4) close(v);
    else b.to(0, v);
  }

  return (
    <div ref={bg} className="sheet-bg" onClick={() => close()}>
      <div ref={sheet} className="sheet stack" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} style={{ transform: "translateY(100%)" }}>
        <div
          className="sheet-grab"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button, a, input")) return;
            drag.current = { y0: e.clientY, x0: body.current?.x ?? 0 };
            track.current.reset();
            track.current.add(e.clientY, e.timeStamp);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !body.current) return;
            const raw = d.x0 + e.clientY - d.y0;
            track.current.add(e.clientY, e.timeStamp);
            body.current.set(raw < 0 ? raw * 0.2 : raw); // rubber-band upward
          }}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <span className="grabber" aria-hidden />
          {title !== undefined && (
            <div className="row between">
              <div className="title">{title}</div>
              <button className="icon-btn" aria-label="Close" onClick={() => close()}>✕</button>
            </div>
          )}
        </div>
        {children}
      </div>
    </div>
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
