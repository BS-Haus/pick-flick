"use client";
import { useEffect, useMemo, useState } from "react";
import type { ListView } from "@/lib/view";
import type { RankedItem } from "@/lib/data";
import { AddTitles } from "./AddTitles";
import { Avatar, Poster, Sheet, StarInput, StarRow, Ticket, TitleRow, api, imdbUrl, useToast } from "./ui";
import { tick } from "@/lib/spring";

type Kind = "movie" | "series";

const scoreMeta = (i: RankedItem) =>
  i.avg !== null ? (
    <>
      <span className="score-pill">★ {i.avg}</span> · {i.ratings.length} {i.ratings.length === 1 ? "score" : "scores"}
    </>
  ) : (
    "No scores yet"
  );

/** The owner's profile: a ranked list. Tap a title for its sheet. */
export function OwnerView({ view, reload }: { view: ListView; reload: () => Promise<void> }) {
  const [kind, setKind] = useState<Kind>("movie");
  const [adding, setAdding] = useState<false | "list" | "seen">(false);
  const [open, setOpen] = useState<string | null>(null);
  const [hl, setHl] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [allSoon, setAllSoon] = useState(false);
  const { toast, show } = useToast();

  const live = useMemo(() => view.items.filter((i) => i.kind === kind && !i.watchedAt), [view.items, kind]);
  const showing = live.filter((i) => i.slot === "showing");
  const soon = live.filter((i) => i.slot === "soon");
  const recs = live.filter((i) => i.slot === "inbox");
  const watched = useMemo(
    () => view.items.filter((i) => i.watchedAt).sort((a, b) => (b.watchedAt ?? "").localeCompare(a.watchedAt ?? "")),
    [view.items],
  );
  const openItem = view.items.find((i) => i.id === open) ?? null;
  const unread = view.inbox.filter((m) => m.unread).length;

  useEffect(() => {
    if (unread) api("/api/inbox", "POST").catch(() => {});
  }, [unread]);

  async function share() {
    const url = `${location.origin}/u/${view.owner.key}`;
    const text = "Help me pick what to watch next. Score my top 5 on Pick Flick:";
    if (navigator.share) {
      try {
        await navigator.share({ title: "Pick Flick", text, url });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    show("Link copied. Send it to your friends.");
  }

  // Run a highlight down the list, slowing like a wheel, and land on a weighted pick.
  function surprise() {
    if (showing.length < 2 || spinning) return;
    const weights = showing.map((i) => Math.pow((i.avg ?? 2.5) + 0.5, 2));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let target = 0;
    for (; target < weights.length - 1; target++) if ((r -= weights[target]) <= 0) break;
    setSpinning(true);
    let steps = showing.length * 2 + target;
    let i = -1;
    const step = () => {
      i = (i + 1) % showing.length;
      setHl(showing[i].id);
      tick(4);
      if (--steps >= 0) setTimeout(step, 55 + Math.max(0, 8 - steps) * 38);
      else {
        tick([10, 40, 20]);
        setTimeout(() => {
          setSpinning(false);
          setHl(null);
          setOpen(showing[target].id);
        }, 420);
      }
    };
    step();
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
      <div className="profile">
        <div className="row between">
          <Avatar name={view.owner.name} />
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small ghost" onClick={() => setAdding("list")}>+ Add</button>
            <button className="btn small" onClick={share}>Share</button>
          </div>
        </div>
        <div>
          <h1 className="display" style={{ fontSize: 32 }}>{view.owner.name}</h1>
          <div className="stats" style={{ marginTop: 8 }}>
            <div><b className="num">{view.items.filter((i) => !i.watchedAt).length}</b><span>to watch</span></div>
            <div><b className="num">{watched.length}</b><span>watched</span></div>
            <div><b className="num">{view.raters}</b><span>{view.raters === 1 ? "friend picking" : "friends picking"}</span></div>
          </div>
        </div>
        <Mood
          value={view.owner.lookingFor}
          onSave={async (t) => {
            await api("/api/profile", "POST", { lookingFor: t });
            await reload();
            show("Saved. Friends will see it.");
          }}
        />
      </div>

      <div className="row between" style={{ marginTop: 22 }}>
        <div className="seg" role="tablist">
          {(["movie", "series"] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "movie" ? "Films" : "Series"}
            </button>
          ))}
        </div>
        <button className="btn small ghost" onClick={surprise} disabled={showing.length < 2 || spinning}>
          Surprise me
        </button>
      </div>

      <div className="section">
        <h2>Now Showing</h2>
        <span className="small muted num">{showing.length}/5</span>
      </div>
      {showing.length === 0 ? (
        <div className="card center stack" style={{ justifyItems: "center" }}>
          <div className="muted">No {kind === "movie" ? "films" : "series"} yet.</div>
          <button className="btn small" onClick={() => setAdding("list")}>Add your first</button>
        </div>
      ) : (
        <div className="list">
          {showing.map((i, n) => (
            <TitleRow key={i.id} rank={n + 1} title={i.title} poster={i.poster} meta={scoreMeta(i)} highlight={hl === i.id} onClick={() => !spinning && setOpen(i.id)} />
          ))}
        </div>
      )}

      <div className="section">
        <h2>Coming Soon</h2>
        <span className="small muted num">{soon.length}</span>
      </div>
      {soon.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>Your queue. Whenever a spot opens in Now Showing, the best-scored title here moves up.</p>
      ) : (
        <>
          <div className="list">
            {[...soon]
              .sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))
              .slice(0, allSoon ? undefined : 5)
              .map((i) => (
                <TitleRow key={i.id} title={i.title} poster={i.poster} meta={scoreMeta(i)} onClick={() => setOpen(i.id)} />
              ))}
          </div>
          {soon.length > 5 && (
            <button className="link small" style={{ marginTop: 10 }} onClick={() => setAllSoon(!allSoon)}>
              {allSoon ? "Show fewer" : `Show all ${soon.length}`}
            </button>
          )}
        </>
      )}

      <div className="section">
        <h2>Recommended to you</h2>
        {recs.length > 0 && <span className="small muted num">{recs.length}</span>}
      </div>
      {recs.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>
          {showing.length < 5
            ? "While Now Showing has room, friends' picks go straight in. After that they wait here for you."
            : "Friends' picks wait here, anonymously, for you to accept or pass."}
        </p>
      ) : (
        <div className="list">
          {recs.map((i) => (
            <TitleRow
              key={i.id}
              title={i.title}
              poster={i.poster}
              meta={i.because ? <>If you liked {i.because}</> : scoreMeta(i)}
              onClick={() => setOpen(i.id)}
            />
          ))}
        </div>
      )}

      <div className="section">
        <h2>Watched</h2>
        <button className="link small" onClick={() => setAdding("seen")}>+ Log what you&apos;ve seen</button>
      </div>
      {watched.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>
          Log films and series you&apos;ve already seen. Rate the ones you loved, so friends know what to recommend.
        </p>
      ) : (
        <>
          <div className="shelf-x">
            {watched.map((w) => (
              <button key={w.id} className="tile" onClick={() => setOpen(w.id)}>
                <Poster title={w.title} poster={w.poster} size="md" />
                <b>{w.title}</b>
                {w.myScore ? <StarRow value={w.myScore} size={11} /> : <span className="small faint">Rate it</span>}
              </button>
            ))}
          </div>
        </>
      )}

      {view.inbox.length > 0 && (
        <>
          <div className="section">
            <h2>Thank-yous</h2>
            {unread > 0 && <span className="badge">{unread} new</span>}
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {view.inbox.slice(0, 6).map((m) => (
              <div key={m.id} className="card" style={{ padding: 14 }}>
                <div className="small muted">
                  <a href={`/u/${m.fromKey}`}>{m.from}</a> watched {m.title ? <b style={{ color: "var(--text)" }}>{m.title}</b> : "something"} because of you
                </div>
                <div className="note" style={{ marginTop: 8 }}>“{m.body}”</div>
              </div>
            ))}
          </div>
        </>
      )}

      {view.friends.length > 0 && (
        <>
          <div className="section">
            <h2>Return the favour</h2>
          </div>
          <div className="list">
            {view.friends.map((f) => (
              <a key={f.name_key} href={`/u/${f.name_key}`} className="row-item" style={{ gridTemplateColumns: "auto 1fr auto", textDecoration: "none" }}>
                <span className="avatar" style={{ width: 36, height: 36, fontSize: 15 }}>{f.name[0]?.toUpperCase()}</span>
                <span className="meta">
                  <b>{f.name}</b>
                  <span>{f.theyRatedMine && !f.iRatedTheirs ? "Picked for you. Pick for them." : f.toRate ? `${f.toRate} to score` : "All caught up"}</span>
                </span>
                <span className="faint">›</span>
              </a>
            ))}
          </div>
        </>
      )}

      <div className="center" style={{ marginTop: 34 }}>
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

      {openItem && <ItemSheet key={openItem.id} item={openItem} onClose={() => setOpen(null)} patch={patch} show={show} />}

      {adding && (
        <AddTitles
          owner={view.owner.key}
          ownerName={view.owner.name}
          isOwner
          seen={adding === "seen"}
          heading={adding === "seen" ? "Films and series you've seen" : undefined}
          ownerTitles={[]}
          onClose={() => setAdding(false)}
          onAdded={async (n) => {
            await reload();
            show(n ? (adding === "seen" ? `Logged ${n}. Tap one to rate it.` : `Added ${n}`) : "Already on your list");
          }}
        />
      )}
      {toast}
    </>
  );
}

function ItemSheet({
  item,
  onClose,
  patch,
  show,
}: {
  item: RankedItem;
  onClose: () => void;
  patch: (id: string, body: object, msg?: string) => Promise<void>;
  show: (m: string) => void;
}) {
  const notes = item.ratings.filter((r) => r.note);
  const act = (body: object, msg: string) => {
    onClose();
    patch(item.id, body, msg);
  };
  // Watching keeps the sheet open: it turns into "How was it?"
  const watch = () => patch(item.id, { watched: true });
  return (
    <Sheet onClose={onClose}>
      <div className="stack center" style={{ justifyItems: "center", gap: 14 }}>
        <Poster title={item.title} poster={item.poster} size="lg" />
        <div>
          <div className="title" style={{ fontSize: 24 }}>{item.title}</div>
          <div className="muted small" style={{ marginTop: 4 }}>
            {[item.year, item.kind === "series" ? "Series" : "Film"].filter(Boolean).join(" · ")} ·{" "}
            <a href={item.imdbId ? `https://www.imdb.com/title/${item.imdbId}/` : imdbUrl(item.title, item.year)} target="_blank" rel="noreferrer">
              IMDb
            </a>
          </div>
        </div>
        {item.avg !== null ? (
          <Ticket value={item.avg} label={<>Admit one<br />{item.ratings.length} {item.ratings.length === 1 ? "score" : "scores"}</>} />
        ) : (
          <span className="chip">No scores yet</span>
        )}
        {item.suggested && !item.watchedAt && (
          <div className="small" style={{ color: "var(--accent)" }}>
            A friend recommended this{item.because ? <> because you liked {item.because}</> : null}. You&apos;ll find out who once you&apos;ve watched it.
          </div>
        )}
      </div>
      {notes.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          {notes.map((n, i) => (
            <div key={i} className="note">“{n.note}”</div>
          ))}
        </div>
      )}

      {item.watchedAt ? (
        <Watched item={item} patch={patch} show={show} onClose={onClose} />
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {item.slot === "inbox" ? (
            <>
              <button className="btn block lg" onClick={() => act({ slot: "soon" }, "Added to your queue")}>Add to my queue</button>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn ghost block" onClick={watch}>Seen it</button>
                <button className="btn ghost block" onClick={() => act({ deleted: true }, "Passed")}>Pass</button>
              </div>
            </>
          ) : (
            <>
              <button className="btn block lg" onClick={watch}>Mark as watched</button>
              <div className="row" style={{ gap: 8 }}>
                {item.slot === "showing" && <button className="btn ghost block" onClick={() => act({ slot: "soon" }, "Moved to Coming Soon")}>Move down</button>}
                {item.slot === "soon" && <button className="btn ghost block" onClick={() => act({ slot: "showing" }, "Now Showing")}>Move up</button>}
                <button className="btn ghost block" onClick={() => act({ deleted: true }, "Removed")}>Remove</button>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Watched({
  item,
  patch,
  show,
  onClose,
}: {
  item: RankedItem;
  patch: (id: string, body: object, msg?: string) => Promise<void>;
  show: (m: string) => void;
  onClose: () => void;
}) {
  const [to, setTo] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const people = [
    ...(item.suggested && item.addedByKey ? [{ name: item.addedBy!, key: item.addedByKey, what: "recommended it" + (item.because ? ` because you liked ${item.because}` : "") }] : []),
    ...item.ratings
      .filter((r) => r.voterKey)
      .map((r) => ({ name: r.voter!, key: r.voterKey!, what: `scored it ${r.score}${r.note ? `: “${r.note}”` : ""}` })),
  ];

  async function send() {
    try {
      await api("/api/thanks", "POST", { itemId: item.id, to, body: msg });
      show("Thanks sent");
      setTo(null);
      setMsg("");
    } catch (e: any) {
      show(e.message);
    }
  }

  return (
    <div className="stack">
      <div className="stack center" style={{ justifyItems: "center", gap: 6 }}>
        <span className="eyebrow">{item.myScore ? "Your verdict" : "How was it?"}</span>
        <StarInput value={item.myScore} onChange={(v) => patch(item.id, { myScore: v })} />
        <span className="small faint">
          {item.myScore ? "Friends see this, so they can recommend more like it." : "Optional. It helps friends recommend more like it."}
        </span>
      </div>
      {people.length > 0 && <span className="eyebrow">Who to thank</span>}
      {people.map((p) => (
        <div key={p.key + p.what} className="stack" style={{ gap: 8 }}>
          <div className="row between">
            <span className="small">
              <b>{p.name}</b> <span className="muted">{p.what}</span>
            </span>
            <button className="btn small ghost" onClick={() => setTo(to === p.key ? null : p.key)}>Say thanks</button>
          </div>
          {to === p.key && (
            <div className="row">
              <input className="input" autoFocus placeholder="Watched it. Loved it, thank you!" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={280} />
              <button className="btn small" disabled={!msg.trim()} onClick={send}>Send</button>
            </div>
          )}
        </div>
      ))}
      <button
        className="link small"
        style={{ justifySelf: "center" }}
        onClick={() => {
          onClose();
          patch(item.id, { watched: false }, "Back on your list");
        }}
      >
        Not watched after all
      </button>
    </div>
  );
}

function Mood({ value, onSave }: { value: string | null; onSave: (t: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ?? "");
  if (!editing)
    return (
      <button className="mood" onClick={() => setEditing(true)}>
        <span className="eyebrow">In the mood for</span>
        <span>{value || <span className="muted">Tell friends what you&apos;re after: a genre, a director, a feeling…</span>}</span>
      </button>
    );
  return (
    <div className="mood stack" style={{ gap: 8 }}>
      <span className="eyebrow">In the mood for</span>
      <input className="input" autoFocus maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Slow-burn sci-fi, anything by Sciamma, a cosy series…" />
      <div className="row">
        <button
          className="btn small"
          onClick={async () => {
            await onSave(text);
            setEditing(false);
          }}
        >
          Save
        </button>
        <button className="link small" onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </div>
  );
}
