"use client";
import { useEffect, useRef, useState } from "react";
import { Poster, Sheet, api } from "./ui";

type Kind = "movie" | "series";
export type Draft = { title: string; year: number | null; kind: Kind; poster?: string | null; imdbId?: string | null };
type Hit = Draft & { extra: string };

/** Bottom sheet: search with posters, or import from a photo of your watchlist. */
export function AddTitles({
  owner,
  ownerName,
  isOwner,
  ownerTitles,
  brief,
  watched = [],
  initialBecause = "",
  heading,
  seen = false,
  onClose,
  onAdded,
}: {
  owner: string;
  ownerName: string;
  isOwner: boolean;
  ownerTitles: string[];
  brief?: string | null;
  watched?: { title: string; score: number | null }[];
  initialBecause?: string;
  heading?: string;
  /** Owner logging titles they've already watched. */
  seen?: boolean;
  onClose: () => void;
  onAdded: (n: number) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [offline, setOffline] = useState(false);
  const [picked, setPicked] = useState<Draft[]>([]);
  const [kind, setKind] = useState<Kind>("movie");
  const [because, setBecause] = useState(initialBecause);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState("");
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setHits([]);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal }).then((r) => r.json());
        setHits(r.results ?? []);
        setOffline(!!r.offline);
      } catch {}
    }, 220);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const add = (d: Draft) => {
    setPicked((p) => (p.some((x) => x.title.toLowerCase() === d.title.toLowerCase()) ? p : [...p, d]));
    setQ("");
    setHits([]);
  };

  // Several screenshots at once; each is read in turn and its titles added to the picked list.
  async function fromPhotos(files: File[]) {
    setBusy(true);
    setError("");
    let found = 0;
    try {
      for (const [n, f] of files.slice(0, 10).entries()) {
        setReading(files.length > 1 ? `Reading screenshot ${n + 1} of ${Math.min(files.length, 10)}…` : "Reading your screenshot…");
        const r = await api<{ titles: Draft[] }>("/api/extract", "POST", { image: await shrink(f) });
        r.titles.forEach(add);
        found += r.titles.length;
      }
      if (!found) setError("Couldn't spot any titles in those.");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
      setReading("");
      if (file.current) file.current.value = "";
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/items", "POST", {
        owner,
        items: picked.map((p) => ({ ...p, because: isOwner ? null : because, watched: isOwner && seen })),
      });
      onAdded(r.added);
      onClose();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={heading ?? (isOwner ? "Add to your list" : `Recommend to ${ownerName}`)} onClose={onClose}>

        {!isOwner && (brief || watched.length > 0) && (
          <div className="stack" style={{ gap: 8 }}>
            {brief && (
              <div className="mood">
                <span className="eyebrow">In the mood for</span>
                <span>{brief}</span>
              </div>
            )}
            {watched.length > 0 && (
              <div className="small muted">
                Already watched:{" "}
                {watched.slice(0, 8).map((w, i) => (
                  <span key={w.title}>
                    {i ? ", " : ""}
                    <b style={{ color: "var(--text)" }}>{w.title}</b>
                    {w.score ? ` ★${w.score}` : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <input
          className="input"
          placeholder="Search films and series…"
          value={q}
          autoFocus
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim()) {
              e.preventDefault();
              hits[0] ? add(hits[0]) : add({ title: q.trim(), year: null, kind });
            }
          }}
        />

        {hits.length > 0 && (
          <div className="hits">
            {hits.map((h) => (
              <button key={h.imdbId} className="hit" onClick={() => add(h)}>
                <Poster title={h.title} poster={h.poster} size="sm" />
                <div>
                  <b>{h.title}</b>
                  <div className="muted small">
                    {h.year ?? ""} · {h.kind === "series" ? "Series" : "Film"}
                    {h.extra ? ` · ${h.extra}` : ""}
                  </div>
                </div>
                <span className="icon-btn" aria-hidden>+</span>
              </button>
            ))}
          </div>
        )}

        {q.trim().length >= 2 && (hits.length === 0 || offline) && (
          <div className="row between">
            <div className="seg">
              {(["movie", "series"] as const).map((k) => (
                <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {k === "movie" ? "Film" : "Series"}
                </button>
              ))}
            </div>
            <button className="btn small" onClick={() => add({ title: q.trim(), year: null, kind })}>
              Add “{q.trim().slice(0, 18)}”
            </button>
          </div>
        )}

        {isOwner && (
          <>
            <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files?.length && fromPhotos([...e.target.files])} />
            <button className="btn ghost block" disabled={busy} onClick={() => file.current?.click()}>
              {reading || "📷  Add from screenshots"}
            </button>
          </>
        )}

        {picked.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <div className="eyebrow" style={{ marginTop: 6 }}>
              {picked.length} to add
            </div>
            {picked.map((p, i) => (
              <div key={p.title} className="check">
                <Poster title={p.title} poster={p.poster} size="sm" />
                <div style={{ flex: 1 }}>
                  <b>{p.title}</b> <span className="muted small">{p.year ?? ""}</span>
                </div>
                <button
                  className="chip"
                  style={{ border: 0 }}
                  onClick={() => setPicked((all) => all.map((x, j) => (j === i ? { ...x, kind: x.kind === "movie" ? "series" : "movie" } : x)))}
                >
                  {p.kind === "series" ? "Series" : "Film"} ⇄
                </button>
                <button className="link" aria-label={`Remove ${p.title}`} onClick={() => setPicked((all) => all.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {!isOwner && picked.length > 0 && ownerTitles.length > 0 && (
          <label className="stack" style={{ gap: 6 }}>
            <span className="muted small">If they liked… (optional)</span>
            <select className="input" value={because} onChange={(e) => setBecause(e.target.value)}>
              <option value="">Pick one of {ownerName}&apos;s titles</option>
              {ownerTitles.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}

        {error && <p className="error">{error}</p>}
        <button className="btn block" disabled={busy || picked.length === 0} onClick={save}>
          {isOwner ? (seen ? `Log ${picked.length || ""} as watched` : `Add ${picked.length || ""} to my list`) : `Suggest ${picked.length || ""} anonymously`}
        </button>
    </Sheet>
  );
}

async function shrink(f: File, max = 1600): Promise<string> {
  const img = await createImageBitmap(f);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
