"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Poster } from "./ui";
import { Body, SNAPPY, SOLID, Tracker, tick } from "@/lib/spring";

export interface ReorderRow {
  id: string;
  title: string;
  poster: string | null;
}

/**
 * Drag a row by its handle. The row tracks the finger 1:1; the rows it passes slide out
 * of the way on a snappy spring, with a tick each time the slot changes. On release the
 * row lands in its slot on a solid spring that carries the release speed.
 * `scores[i]` is shown beside whatever sits at position i.
 */
export function Reorder({ rows, scores, onChange }: { rows: ReorderRow[]; scores: number[]; onChange: (ids: string[]) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const bodies = useRef(new Map<string, Body>());
  const els = useRef(new Map<string, HTMLDivElement>());
  const drag = useRef<{ id: string; from: number; y0: number; slot: number; h: number } | null>(null);
  const landing = useRef<{ id: string; x: number; v: number } | null>(null);
  const track = useRef(new Tracker());
  const [lifted, setLifted] = useState<string | null>(null);

  const bodyFor = (id: string) => {
    let b = bodies.current.get(id);
    if (!b) {
      b = new Body(0, SNAPPY, (x) => {
        const el = els.current.get(id);
        if (el) el.style.transform = `translateY(${x}px)`;
      });
      bodies.current.set(id, b);
    }
    return b;
  };

  useEffect(() => () => bodies.current.forEach((b) => b.stop()), []);

  // After the DOM reorders, the dropped row continues from where the finger left it.
  useLayoutEffect(() => {
    const l = landing.current;
    if (!l) return;
    landing.current = null;
    for (const r of rows) if (r.id !== l.id) bodyFor(r.id).set(0);
    const b = bodyFor(l.id);
    b.feel = SOLID;
    b.set(l.x);
    b.onRest = () => {
      b.feel = SNAPPY;
      b.onRest = undefined;
    };
    b.to(0, l.v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  function rowHeight() {
    const a = els.current.get(rows[0]?.id);
    const b = els.current.get(rows[1]?.id);
    if (a && b) return b.offsetTop - a.offsetTop;
    return (a?.offsetHeight ?? 70) + 8;
  }

  function move(from: number, to: number) {
    if (from === to) return rows.map((r) => r.id);
    const ids = rows.map((r) => r.id);
    const [x] = ids.splice(from, 1);
    ids.splice(to, 0, x);
    return ids;
  }

  function down(e: React.PointerEvent, id: string, from: number) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, from, y0: e.clientY, slot: from, h: rowHeight() };
    track.current.reset();
    track.current.add(e.clientY, e.timeStamp);
    bodyFor(id).stop();
    setLifted(id);
    tick(8);
  }

  function moveTo(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    track.current.add(e.clientY, e.timeStamp);
    const n = rows.length;
    let dy = e.clientY - d.y0;
    // Rubber-band past the ends of the list.
    const min = -d.from * d.h;
    const max = (n - 1 - d.from) * d.h;
    if (dy < min) dy = min + (dy - min) * 0.3;
    if (dy > max) dy = max + (dy - max) * 0.3;
    bodyFor(d.id).set(dy);
    const slot = Math.max(0, Math.min(n - 1, Math.round(d.from + dy / d.h)));
    if (slot !== d.slot) {
      d.slot = slot;
      tick(4);
      rows.forEach((r, i) => {
        if (r.id === d.id) return;
        let off = 0;
        if (d.from < slot && i > d.from && i <= slot) off = -d.h;
        if (slot < d.from && i >= slot && i < d.from) off = d.h;
        bodyFor(r.id).to(off);
      });
    }
  }

  function up(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    setLifted(null);
    if (!d) return;
    const b = bodyFor(d.id);
    const v = track.current.velocity(e.timeStamp);
    if (d.slot === d.from) {
      b.feel = SOLID;
      b.onRest = () => {
        b.feel = SNAPPY;
        b.onRest = undefined;
      };
      b.to(0, v);
      return;
    }
    landing.current = { id: d.id, x: b.x - (d.slot - d.from) * d.h, v };
    tick(10);
    onChange(move(d.from, d.slot));
  }

  function nudge(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    tick(4);
    onChange(move(i, j));
  }

  return (
    <div ref={list} className="reorder">
      {rows.map((r, i) => (
        <div
          key={r.id}
          ref={(el) => {
            if (el) els.current.set(r.id, el);
            else els.current.delete(r.id);
          }}
          className={`ro ${lifted === r.id ? "lifted" : ""}`}
        >
          <span className="pos">{i + 1}</span>
          <Poster title={r.title} poster={r.poster} />
          <b style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>{r.title}</b>
          <span className="score-pill">★ {scores[i]}</span>
          <button
            className="handle"
            aria-label={`Move ${r.title}. Use the arrow keys.`}
            style={{ border: 0, background: "none" }}
            onPointerDown={(e) => down(e, r.id, i)}
            onPointerMove={moveTo}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") (e.preventDefault(), nudge(i, -1));
              if (e.key === "ArrowDown") (e.preventDefault(), nudge(i, 1));
            }}
          >
            ≡
          </button>
        </div>
      ))}
    </div>
  );
}
