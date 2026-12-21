"use client";
import { useLayoutEffect, useRef, useState } from "react";
import type { RankedItem } from "@/lib/data";
import { PopcornMeter } from "./Popcorn";
import { Poster, imdbUrl } from "./ui";
import { Body, SOLID, Tracker, tick } from "@/lib/spring";

export type Draft = Record<string, { score: number; note: string }>;

const SLOT_LABEL = { showing: "Now Showing", soon: "Coming Soon", inbox: "Recommended by a friend" } as const;

/**
 * One title at a time, full screen. Fill the bucket, then swipe left (or tap Next).
 * Swipe right goes back. The card follows the finger 1:1 and is released into a spring
 * that carries the flick: it commits when it would coast past a third of the width.
 */
export function Story({
  items,
  draft,
  setDraft,
  ownerName,
  onClose,
  onDone,
}: {
  items: RankedItem[];
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  ownerName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [index, setIndex] = useState(() => {
    const first = items.findIndex((i) => !draft[i.id]);
    return first < 0 ? 0 : first;
  });
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<Body | null>(null);
  const drag = useRef<{ x0: number; y0: number; axis: "x" | "y" | null } | null>(null);
  const track = useRef(new Tracker());
  const busy = useRef(false);
  const [noting, setNoting] = useState(false);

  const item = items[index];
  const d = item ? draft[item.id] : undefined;
  const last = index === items.length - 1;

  useLayoutEffect(() => {
    body.current = new Body(0, SOLID, (x) => {
      const el = card.current;
      if (!el) return;
      const w = el.offsetWidth || 360;
      el.style.transform = `translateX(${x}px) rotate(${(x / w) * 6}deg)`;
      el.style.opacity = String(1 - Math.min(0.6, Math.abs(x) / w));
    });
    return () => body.current?.stop();
  }, []);

  const setFor = (patch: Partial<{ score: number; note: string }>) =>
    item && setDraft((all) => ({ ...all, [item.id]: { score: all[item.id]?.score ?? 3, note: all[item.id]?.note ?? "", ...patch } }));

  /** Fling the card out, swap the title, bring the next one in from the other side. */
  function go(dir: 1 | -1, v = 0) {
    const b = body.current;
    const w = card.current?.offsetWidth || 360;
    if (busy.current) return;
    if (dir === 1 && last) return onDone();
    if (dir === -1 && index === 0) return b?.to(0, v);
    if (!b) return setIndex(index + dir);
    busy.current = true;
    tick(6);
    b.onRest = () => {
      b.onRest = undefined;
      setIndex((i) => i + dir);
      setNoting(false);
      b.set(dir * w * 0.35);
      b.to(0, 0);
      busy.current = false;
    };
    b.to(-dir * w * 1.1, v);
  }

  function skip() {
    if (!item) return;
    setDraft((all) => {
      const { [item.id]: _, ...rest } = all;
      return rest;
    });
    go(1);
  }

  function release(e: React.PointerEvent) {
    const s = drag.current;
    drag.current = null;
    const b = body.current;
    if (!s || s.axis !== "x" || !b) return;
    const v = track.current.velocity(e.timeStamp);
    const w = card.current?.offsetWidth || 360;
    const p = b.projected(v);
    if (p < -w / 3 && d) go(1, v);
    else if (p > w / 3 && index > 0) go(-1, v);
    else b.to(0, v);
  }

  if (!item) return null;

  return (
    <div className="story" role="dialog" aria-label={`Pick for ${ownerName}`}>
      <div className="story-top">
        <div className="bars" aria-hidden>
          {items.map((it, i) => (
            <span key={it.id}>
              <i style={{ transform: `scaleX(${draft[it.id] || i < index ? 1 : i === index ? 0.12 : 0})` }} />
            </span>
          ))}
        </div>
        <div className="row between">
          <span className="small muted num">
            {index + 1} of {items.length} · {SLOT_LABEL[item.slot]}
          </span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </div>
      </div>

      <div
        ref={card}
        className="story-card"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button, a, input, textarea, .bucket")) return;
          drag.current = { x0: e.clientX, y0: e.clientY, axis: null };
          track.current.reset();
          track.current.add(e.clientX, e.timeStamp);
        }}
        onPointerMove={(e) => {
          const s = drag.current;
          const b = body.current;
          if (!s || !b) return;
          const dx = e.clientX - s.x0;
          const dy = e.clientY - s.y0;
          if (!s.axis) {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            s.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
            if (s.axis === "x") e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (s.axis !== "x") return;
          track.current.add(e.clientX, e.timeStamp);
          // Resist where you can't go: back from the first card, forward before scoring.
          const blocked = (dx > 0 && index === 0) || (dx < 0 && !d);
          b.set(blocked ? dx * 0.25 : dx);
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <Poster title={item.title} poster={item.poster} size="lg" />
        <div className="center">
          <div className="title">{item.title}</div>
          <div className="small muted" style={{ marginTop: 4 }}>
            {[item.year, item.kind === "series" ? "Series" : "Film"].filter(Boolean).join(" · ")} ·{" "}
            <a href={item.imdbId ? `https://www.imdb.com/title/${item.imdbId}/` : imdbUrl(item.title, item.year)} target="_blank" rel="noreferrer">
              IMDb
            </a>
          </div>
          {item.because && <div className="small" style={{ color: "var(--accent)", marginTop: 4 }}>For fans of {item.because}</div>}
        </div>
        <PopcornMeter value={d?.score ?? null} onChange={(score) => setFor({ score })} />
      </div>

      <div className="story-foot">
        {d && !noting && !d.note && (
          <button className="link" style={{ justifySelf: "center" }} onClick={() => setNoting(true)}>
            + Add a note for {ownerName}
          </button>
        )}
        {d && (noting || d.note) && (
          <input
            autoFocus={noting}
            className="input"
            placeholder={`A note for ${ownerName} (optional)`}
            value={d.note}
            maxLength={280}
            onChange={(e) => setFor({ note: e.target.value })}
          />
        )}
        <div className="row">
          <button className="btn ghost" onClick={skip}>Haven&apos;t seen it</button>
          <button className="btn block" disabled={!d} onClick={() => go(1)}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
