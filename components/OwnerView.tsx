"use client";
import { useEffect, useMemo, useState } from "react";
import type { ListView } from "@/lib/view";
import type { RankedItem } from "@/lib/data";
import { AddTitles } from "./AddTitles";
import { CoverFlow, Poster, StarRow, StarInput, api, imdbUrl, useToast } from "./ui";

type Kind = "movie" | "series";

export function OwnerView({ view, reload }: { view: ListView; reload: () => Promise<void> }) {
  const [kind, setKind] = useState<Kind>("movie");
  const [index, setIndex] = useState(0);
  const [adding, setAdding] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const { toast, show } = useToast();

  const upNext = useMemo(() => view.items.filter((i) => i.kind === kind && !i.watchedAt), [view.items, kind]);
  const watched = useMemo(
    () => view.items.filter((i) => i.watchedAt).sort((a, b) => (b.watchedAt ?? "").localeCompare(a.watchedAt ?? "")),
    [view.items],
  );
  const current = upNext[Math.min(index, upNext.length - 1)];
  const unread = view.inbox.filter((m) => m.unread).length;
  const shareUrl = typeof window !== "undefined" ? `${location.origin}/u/${view.owner.key}` : "";

  useEffect(() => setIndex(0), [kind]);
  useEffect(() => {
    if (unread) api("/api/inbox", "POST").catch(() => {});
  }, [unread]);

  async function share() {
    const text = `Help me pick what to watch next 🍿 Score my list on Pick Flick:`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Pick Flick", text, url: shareUrl });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(`${text} ${shareUrl}`);
    show("Link copied. Send it to your friends.");
  }

  // Spin the flow and land on a random title; higher scores are likelier.
  function surprise() {
    if (upNext.length < 2) return;
    const weights = upNext.map((i) => Math.pow((i.avg ?? 2.5) + 0.5, 2));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let target = 0;
    for (; target < weights.length - 1; target++) if ((r -= weights[target]) <= 0) break;
    setSpinning(true);
    let steps = upNext.length * 2 + target - index;
    let i = index;
    const tick = () => {
      i = (i + 1) % upNext.length;
      setIndex(i);
      if (--steps > 0) setTimeout(tick, 60 + Math.max(0, 14 - steps) * 22);
      else {
        setIndex(target);
        setSpinning(false);
        navigator.vibrate?.([10, 40, 20]);
      }
    };
    tick();
  }

  async function patch(id: string, body: object, msg?: string) {
    try {
      await api(`/api/items/${id}`, "PATCH", body);
      await reload();
      if (msg) show(msg);
    } catch (e: any) {
      show(e.message);
    }
  }

  return (
    <>
      <div className="marquee">
        <div className="kicker">PICK FLICK · NOW SHOWING</div>
        <h1>{view.owner.name}&apos;s list</h1>
      </div>

      <div className="row between">
        <div className="seg" role="tablist">
          {(["movie", "series"] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "movie" ? "Films" : "Series"} {view.items.filter((i) => i.kind === k && !i.watchedAt).length || ""}
            </button>
          ))}
        </div>
        <button className="btn small" onClick={() => setAdding(true)}>+ Add</button>
      </div>

      {upNext.length === 0 ? (
        <div className="letterboard center" style={{ margin: "22px 0" }}>
          <div className="l1">No {kind === "movie" ? "films" : "series"} yet</div>
          <div className="l2">Add a few, then send it to friends</div>
        </div>
      ) : (
        <>
          <CoverFlow
            items={upNext}
            index={Math.min(index, upNext.length - 1)}
            onIndex={setIndex}
            spinning={spinning}
            badge={(it, i) => (it.avg !== null ? <span className="rank-no">#{i + 1}</span> : null)}
          />
          {current && !spinning && (
            <Details item={current} onWatched={() => patch(current.id, { watched: true }, "Marked watched. See who recommended it below.")} onRemove={() => patch(current.id, { deleted: true }, "Removed")} />
          )}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn ghost block" onClick={surprise} disabled={upNext.length < 2 || spinning}>
              🎲 Surprise me
            </button>
          </div>
        </>
      )}

      <div className="panel stack" style={{ marginTop: 18 }}>
        <div>
          <b>Get your friends to score it</b>
          <div className="muted small">
            {view.raters
              ? `${view.raters} friend${view.raters === 1 ? " has" : "s have"} scored your list. Names stay hidden until you've watched it.`
              : "They score each title out of 5 and can suggest new ones. It's all anonymous until you've watched it."}
          </div>
        </div>
        <button className="btn block" onClick={share}>Share my list</button>
      </div>

      {view.inbox.length > 0 && (
        <>
          <div className="section-title">
            Thank-yous {unread > 0 && <span className="badge">{unread}</span>}
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {view.inbox.slice(0, 6).map((m) => (
              <div key={m.id} className="panel" style={{ padding: 12 }}>
                <div className="small muted">
                  <a href={`/u/${m.fromKey}`}>{m.from}</a> watched {m.title ? <b>{m.title}</b> : "something"} because of you
                </div>
                <div className="note" style={{ marginTop: 6 }}>“{m.body}”</div>
              </div>
            ))}
          </div>
        </>
      )}

      {view.friends.length > 0 && (
        <>
          <div className="section-title">Return the favour</div>
          <div className="stack" style={{ gap: 8 }}>
            {view.friends.map((f) => (
              <a key={f.name_key} href={`/u/${f.name_key}`} className="panel row between" style={{ padding: 12, textDecoration: "none" }}>
                <span>
                  <b>{f.name}</b>
                  <span className="muted small"> · {f.theyRatedMine && !f.iRatedTheirs ? "scored yours, score theirs" : f.toRate ? `${f.toRate} to score` : "all caught up"}</span>
                </span>
                <span style={{ color: "var(--gold)" }}>›</span>
              </a>
            ))}
          </div>
        </>
      )}

      {watched.length > 0 && (
        <>
          <div className="section-title">Watched</div>
          <div className="stack" style={{ gap: 10 }}>
            {watched.map((w) => (
              <WatchedRow key={w.id} item={w} onPatch={patch} show={show} />
            ))}
          </div>
        </>
      )}

      <div className="center" style={{ marginTop: 30 }}>
        <button
          className="link small"
          onClick={async () => {
            await api("/api/auth", "DELETE");
            location.href = "/";
          }}
        >
          Sign out
        </button>
      </div>

      {adding && (
        <AddTitles
          owner={view.owner.key}
          ownerName={view.owner.name}
          isOwner
          ownerTitles={[]}
          onClose={() => setAdding(false)}
          onAdded={async (n) => {
            await reload();
            show(n ? `Added ${n}` : "Already on your list");
          }}
        />
      )}
      {toast}
    </>
  );
}

function Details({ item, onWatched, onRemove }: { item: RankedItem; onWatched: () => void; onRemove: () => void }) {
  const notes = item.ratings.filter((r) => r.note);
  return (
    <div className="panel stack" style={{ gap: 10 }}>
      <div className="row between" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="board-font" style={{ fontSize: 28, lineHeight: 1 }}>{item.title}</div>
          <div className="muted small">
            {item.year ?? ""} {item.year ? "·" : ""}{" "}
            <a href={item.imdbId ? `https://www.imdb.com/title/${item.imdbId}/` : imdbUrl(item.title, item.year)} target="_blank" rel="noreferrer">
              IMDb ↗
            </a>
          </div>
        </div>
        {item.avg !== null ? (
          <div className="ticket">
            <span className="big">{item.avg}</span>
            <span className="lbl">
              ADMIT ONE
              <br />
              {item.ratings.length} {item.ratings.length === 1 ? "SCORE" : "SCORES"}
            </span>
          </div>
        ) : (
          <span className="chip">No scores yet</span>
        )}
      </div>
      {item.avg !== null && <StarRow value={item.avg} />}
      {item.suggested && (
        <div className="small" style={{ color: "var(--gold)" }}>
          🎁 Suggested by a friend{item.because ? <> · if you liked <b>{item.because}</b></> : null}
        </div>
      )}
      {notes.map((n, i) => (
        <div key={i} className="note small">“{n.note}”</div>
      ))}
      <div className="row">
        <button className="btn small" onClick={onWatched}>✓ Watched it</button>
        <button className="link small" onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}

function WatchedRow({
  item,
  onPatch,
  show,
}: {
  item: RankedItem;
  onPatch: (id: string, body: object, msg?: string) => Promise<void>;
  show: (m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const people = [
    ...(item.suggested && item.addedByKey ? [{ name: item.addedBy!, key: item.addedByKey, what: "suggested it" + (item.because ? ` (if you liked ${item.because})` : "") }] : []),
    ...item.ratings
      .filter((r) => r.voterKey)
      .map((r) => ({ name: r.voter!, key: r.voterKey!, what: `gave it ${r.score}/5${r.note ? `: “${r.note}”` : ""}` })),
  ];

  async function send() {
    try {
      await api("/api/thanks", "POST", { itemId: item.id, to, body: msg });
      show("Sent 🍿");
      setTo(null);
      setMsg("");
    } catch (e: any) {
      show(e.message);
    }
  }

  return (
    <div className="panel" style={{ padding: 10 }}>
      <div className="row" onClick={() => setOpen(!open)} style={{ cursor: "pointer" }}>
        <Poster title={item.title} poster={item.poster} size="sm" className="mini" />
        <div style={{ flex: 1 }}>
          <b>{item.title}</b>
          <div className="small muted">
            {item.avg !== null ? `Friends: ${item.avg}/5` : "No friend scores"}
            {people.length ? ` · ${people.length} to thank` : ""}
          </div>
        </div>
        <span className="muted">{open ? "–" : "+"}</span>
      </div>
      {open && (
        <div className="stack" style={{ marginTop: 10, gap: 10 }}>
          <div>
            <div className="small muted">Your verdict</div>
            <StarInput value={item.myScore} onChange={(v) => onPatch(item.id, { myScore: v })} />
          </div>
          {people.length === 0 && <div className="small muted">Nobody to thank on this one.</div>}
          {people.map((p) => (
            <div key={p.key + p.what} className="stack" style={{ gap: 6 }}>
              <div className="row between">
                <span className="small">
                  <b>{p.name}</b> <span className="muted">{p.what}</span>
                </span>
                <button className="btn small ghost" onClick={() => setTo(to === p.key ? null : p.key)}>Say thanks</button>
              </div>
              {to === p.key && (
                <div className="row">
                  <input className="input" placeholder="Watched it. This was awesome, thank you!" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={280} />
                  <button className="btn small" disabled={!msg.trim()} onClick={send}>Send</button>
                </div>
              )}
            </div>
          ))}
          <button className="link small" style={{ justifySelf: "start" }} onClick={() => onPatch(item.id, { watched: false }, "Back on the list")}>
            Not watched after all
          </button>
        </div>
      )}
    </div>
  );
}
