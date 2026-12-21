"use client";
import { useEffect, useMemo, useState } from "react";
import type { ListView } from "@/lib/view";
import type { RankedItem } from "@/lib/data";
import { AddTitles } from "./AddTitles";
import { Story, type Draft } from "./Story";
import { Reorder } from "./Reorder";
import { Avatar, Poster, Sheet, StarRow, Ticket, TitleRow, api, useToast } from "./ui";
import { SignIn } from "./SignIn";
import { tick } from "@/lib/spring";

type Stage = "profile" | "story" | "bonus" | "order" | "done";
type Way = { heading: string; because: string };

/**
 * A friend lands on someone's profile. One button starts a story through their top 5,
 * then they put the 5 in order, lock it in, and get three ways to recommend something.
 */
export function FriendView({ view, reload }: { view: ListView; reload: () => Promise<void> }) {
  const { toast, show } = useToast();
  const me = view.me;
  const name = view.owner.name;
  const storeKey = `pf:${view.owner.key}`;

  const unwatched = useMemo(() => view.items.filter((i) => !i.watchedAt), [view.items]);
  const showing = unwatched.filter((i) => i.slot === "showing");
  const main = showing;
  const open = Math.max(0, 5 - showing.length);
  const bonus = unwatched.filter((i) => !main.includes(i));
  const recs = unwatched.filter((i) => i.slot === "inbox");
  const seen = useMemo(
    () => view.items.filter((i) => i.watchedAt).sort((a, b) => (b.myScore ?? 0) - (a.myScore ?? 0)),
    [view.items],
  );
  const lockedBefore = main.length > 0 && main.some((i) => view.myRatings[i.id]);

  const [stage, setStage] = useState<Stage>("profile");
  const [busy, setBusy] = useState(false);
  const [needName, setNeedName] = useState<null | "lock" | Way>(null);
  const [adding, setAdding] = useState<Way | null>(null);
  const [draft, setDraftState] = useState<Draft>(() => {
    const d: Draft = {};
    for (const [id, r] of Object.entries(view.myRatings)) d[id] = { score: r.score, note: r.note ?? "" };
    return d;
  });
  const setDraft = (fn: (d: Draft) => Draft) => setDraftState(fn);

  // Keep an unfinished story if they close the tab.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
      if (saved) setDraftState((d) => ({ ...saved, ...d }));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    localStorage.setItem(storeKey, JSON.stringify(draft));
  }, [draft, storeKey]);

  // Your ranking of their top 5: highest score first, ties in list order.
  const [order, setOrder] = useState<string[]>([]);
  const ranked = order.map((id) => main.find((i) => i.id === id)).filter(Boolean) as RankedItem[];
  const scores = useMemo(
    () => ranked.map((i) => draft[i.id]?.score ?? 0).sort((a, b) => b - a),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [order.join(), draft],
  );

  function toOrder() {
    const ids = main.filter((i) => draft[i.id]).sort((a, b) => draft[b.id].score - draft[a.id].score).map((i) => i.id);
    if (!ids.length) return setStage("profile");
    setOrder(ids);
    setStage("order");
  }

  /** Scores follow the order: the same set of scores, handed out top to bottom. */
  function reorder(ids: string[]) {
    const pool = ids.map((id) => draft[id].score).sort((a, b) => b - a);
    setOrder(ids);
    setDraft((d) => {
      const n = { ...d };
      ids.forEach((id, k) => (n[id] = { ...n[id], score: pool[k] }));
      return n;
    });
  }

  async function lockIn(signedIn = !!me) {
    if (!signedIn) return setNeedName("lock");
    setBusy(true);
    try {
      const all = unwatched.filter((i) => draft[i.id]);
      await api("/api/ballot", "POST", {
        owner: view.owner.key,
        ratings: all.map((i) => ({ itemId: i.id, score: draft[i.id].score, note: draft[i.id].note })),
      });
      localStorage.removeItem(storeKey);
      await reload();
      setStage("done");
      tick([15, 40, 25]);
    } catch (e: any) {
      show(e.message);
    } finally {
      setBusy(false);
    }
  }

  function recommend(way: Way) {
    if (!me) return setNeedName(way);
    setAdding(way);
  }

  const ways: { ic: string; title: string; sub: string; way: Way }[] = [
    ...(view.owner.lookingFor
      ? [{ ic: "✦", title: "Fits their mood", sub: view.owner.lookingFor, way: { heading: `For ${name}'s mood`, because: "" } }]
      : []),
    ...(seen[0]
      ? [{ ic: "♥", title: `Because they loved ${seen[0].title}`, sub: "If they liked that, they'll like…", way: { heading: `If ${name} liked ${seen[0].title}`, because: seen[0].title } }]
      : []),
    { ic: "?", title: "Wildcard", sub: "Something they'd never pick themselves", way: { heading: `A wildcard for ${name}`, because: "" } },
  ];

  const nameSheet =
    needName &&
    (needName === "lock" ? null : (
      <Sheet title="Who's recommending?" onClose={() => setNeedName(null)}>
        <div className="muted small">{name} won&apos;t see it&apos;s you until they&apos;ve watched it. Then they can thank you.</div>
        <SignIn
          cta="Carry on"
          onDone={async (u) => {
            const way = needName as Way;
            setNeedName(null);
            if (u.name_key === view.owner.key) return void (location.href = `/u/${u.name_key}`);
            await reload();
            setAdding(way);
          }}
        />
      </Sheet>
    ));

  const addSheet = adding && (
    <AddTitles
      owner={view.owner.key}
      ownerName={name}
      isOwner={false}
      heading={adding.heading}
      initialBecause={adding.because}
      ownerTitles={[...seen.map((i) => i.title), ...unwatched.map((i) => i.title)]}
      brief={view.owner.lookingFor}
      watched={seen.map((i) => ({ title: i.title, score: i.myScore }))}
      onClose={() => setAdding(null)}
      onAdded={async (n) => {
        await reload();
        show(n ? "Sent. They won't know it's you until they've watched it." : `${name} already has that one`);
      }}
    />
  );

  if (stage === "story" || stage === "bonus")
    return (
      <Story
        items={stage === "story" ? main : bonus}
        draft={draft}
        setDraft={setDraft}
        ownerName={name}
        onClose={() => setStage(stage === "bonus" ? "done" : "profile")}
        onDone={() => (stage === "story" ? toOrder() : lockIn())}
      />
    );

  if (stage === "order")
    return (
      <>
        <div className="hero" style={{ paddingBottom: 10 }}>
          <div className="eyebrow">Your top {ranked.length}</div>
          <h1 className="display" style={{ fontSize: 30 }}>
            {name} should watch <span style={{ color: "var(--accent)" }}>{ranked[0]?.title}</span> first.
          </h1>
          <p className="small">Drag to reorder. Your scores follow the order.</p>
        </div>
        <Reorder rows={ranked} scores={scores} onChange={reorder} />
        {needName === "lock" && !me ? (
          <div className="card stack" style={{ marginTop: 18 }}>
            <div>
              <b>Last step: who are you?</b>
              <div className="muted small">So you can change your picks later, and {name} can thank you once they&apos;ve watched.</div>
            </div>
            <SignIn
              cta="Lock it in"
              onDone={async (u) => {
                setNeedName(null);
                if (u.name_key === view.owner.key) return void (location.href = `/u/${u.name_key}`);
                await lockIn(true);
              }}
            />
          </div>
        ) : (
          <button className="btn block lg accent" style={{ marginTop: 18 }} disabled={busy} onClick={() => lockIn()}>
            Lock it in
          </button>
        )}
        <div className="center" style={{ marginTop: 12 }}>
          <button className="link" onClick={() => setStage("story")}>Back to the scores</button>
        </div>
        {toast}
      </>
    );

  if (stage === "done") {
    const top = ranked[0] ?? main.filter((i) => draft[i.id]).sort((a, b) => draft[b.id].score - draft[a.id].score)[0];
    return (
      <>
        <div className="hero center" style={{ justifyItems: "center" }}>
          <Ticket stamp value="✓" label={<>Locked in<br />{Object.keys(view.myRatings).length} scored</>} />
          {top && (
            <>
              <Poster title={top.title} poster={top.poster} size="md" />
              <h1 className="display" style={{ fontSize: 28 }}>Your #1: {top.title}</h1>
            </>
          )}
          <p className="small">{name} only finds out it was you once they&apos;ve watched it.</p>
        </div>

        <div className="section">
          <h2>Now recommend one</h2>
        </div>
        <Ways ways={ways} onPick={recommend} />

        {bonus.length > 0 && (
          <button className="way" style={{ marginTop: 10 }} onClick={() => setStage("bonus")}>
            <span className="ic">+</span>
            <span>
              <b>Bonus round</b>
              <span>Score {bonus.length} more: their Coming Soon and friends&apos; picks</span>
            </span>
            <span className="faint">›</span>
          </button>
        )}

        <div className="row" style={{ marginTop: 18 }}>
          <button className="btn ghost block" onClick={() => setStage("profile")}>{name}&apos;s profile</button>
          <button className="btn ghost block" onClick={() => setStage("story")}>Change my picks</button>
        </div>
        <YourTurn view={view} />
        {nameSheet}
        {addSheet}
        {toast}
      </>
    );
  }

  // profile
  return (
    <>
      <div className="profile">
        <Avatar name={name} />
        <div>
          <h1 className="display" style={{ fontSize: 32 }}>{name}</h1>
          <div className="stats" style={{ marginTop: 8 }}>
            <div><b className="num">{unwatched.length}</b><span>to watch</span></div>
            <div><b className="num">{seen.length}</b><span>watched</span></div>
            <div><b className="num">{view.raters}</b><span>{view.raters === 1 ? "friend picking" : "friends picking"}</span></div>
          </div>
        </div>
        {view.owner.lookingFor && (
          <div className="mood">
            <span className="eyebrow">In the mood for</span>
            <span>{view.owner.lookingFor}</span>
          </div>
        )}
        {main.length > 0 && (
          <button className="btn block lg" onClick={() => setStage("story")}>
            {lockedBefore ? "Update your picks" : `Pick for ${name}`}
            <span style={{ display: "block", fontSize: 13, fontWeight: 500, opacity: 0.6, marginTop: 2 }}>
              {main.length} {main.length === 1 ? "title" : "titles"} · about a minute
            </span>
          </button>
        )}
      </div>

      {open > 0 && (
        <div className="fill">
          <div className="title">{main.length === 0 ? `${name}'s Now Showing is empty.` : `${open} ${open === 1 ? "spot" : "spots"} open in Now Showing.`}</div>
          <div className="small muted" style={{ marginTop: 4 }}>
            {main.length === 0 ? `Fill it for them. ` : ""}What you recommend goes straight in. {name} won&apos;t know it was you until they&apos;ve watched it.
          </div>
          <div className="slots" aria-hidden>
            {Array.from({ length: 5 }, (_, k) => {
              const it = main[k];
              return it ? <Poster key={k} title={it.title} poster={it.poster} /> : <span key={k} className="slot-empty">+</span>;
            })}
          </div>
          <Ways ways={ways} onPick={recommend} />
        </div>
      )}
      <div>
      </div>

      {main.length > 0 && (
        <>
          <div className="section">
            <h2>Now Showing</h2>
            <span className="small muted num">{main.length}</span>
          </div>
          <div className="list">
            {main.map((i, n) => (
              <TitleRow
                key={i.id}
                rank={n + 1}
                title={i.title}
                poster={i.poster}
                meta={[i.year, i.kind === "series" ? "Series" : "Film"].filter(Boolean).join(" · ")}
                trailing={view.myRatings[i.id] ? <span className="score-pill">★ {view.myRatings[i.id].score}</span> : <span />}
              />
            ))}
          </div>
        </>
      )}

      {seen.length > 0 && (
        <>
          <div className="section">
            <h2>Seen it</h2>
            <span className="small muted num">{seen.length}</span>
          </div>
          <div className="shelf-x">
            {seen.map((w) => (
              <div key={w.id} className="tile">
                <Poster title={w.title} poster={w.poster} size="md" />
                <b>{w.title}</b>
                {w.myScore ? <StarRow value={w.myScore} size={11} /> : <span className="small faint">Not rated</span>}
              </div>
            ))}
          </div>
        </>
      )}

      {recs.length > 0 && (
        <>
          <div className="section">
            <h2>Recommended by friends</h2>
            <span className="small muted num">{recs.length}</span>
          </div>
          <div className="list">
            {recs.map((i) => (
              <TitleRow key={i.id} title={i.title} poster={i.poster} meta={i.because ? `If they liked ${i.because}` : "From a friend"} trailing={<span />} />
            ))}
          </div>
        </>
      )}

      {open === 0 && (
        <>
          <div className="section">
            <h2>Recommend something</h2>
          </div>
          <Ways ways={ways} onPick={recommend} />
        </>
      )}
      <YourTurn view={view} />
      {nameSheet}
      {addSheet}
      {toast}
    </>
  );
}

function Ways({ ways, onPick }: { ways: { ic: string; title: string; sub: string; way: Way }[]; onPick: (w: Way) => void }) {
  return (
    <div className="ways">
      {ways.map((w) => (
        <button key={w.title} className="way" onClick={() => onPick(w.way)}>
          <span className="ic" aria-hidden>{w.ic}</span>
          <span style={{ minWidth: 0 }}>
            <b>{w.title}</b>
            <span>{w.sub}</span>
          </span>
          <span className="faint">›</span>
        </button>
      ))}
    </div>
  );
}

/** "I do you, you do me": nudge the friend to make or share their own list. */
function YourTurn({ view }: { view: ListView }) {
  const me = view.me;
  if (!me) return null;
  return (
    <div className="card stack" style={{ marginTop: 26 }}>
      <div>
        <b>Your turn</b>
        <div className="muted small">
          {me.itemCount === 0 ? `Make your list and ${view.owner.name} can pick for you.` : `Send your list to ${view.owner.name} and get their picks back.`}
        </div>
      </div>
      <a className="btn block center" style={{ textDecoration: "none" }} href={`/u/${me.key}`}>
        {me.itemCount === 0 ? "Make my list" : "Go to my list"}
      </a>
    </div>
  );
}
