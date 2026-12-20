"use client";
import { useEffect, useMemo, useState } from "react";
import type { ListView } from "@/lib/view";
import { AddTitles } from "./AddTitles";
import { PopcornMeter } from "./Popcorn";
import { CoverFlow, Poster, Sheet, StarRow, api, imdbUrl, useToast } from "./ui";
import { SignIn } from "./SignIn";

type Draft = Record<string, { score: number; note: string }>;

/** A friend scores someone's list: Cover Flow → popcorn → review → lock it in. */
export function FriendView({ view, reload }: { view: ListView; reload: () => Promise<void> }) {
  const { toast, show } = useToast();
  const me = view.me;
  const storeKey = `pf:${view.owner.key}`;
  const SHELF_ORDER = { showing: 0, soon: 1, inbox: 2 } as const;
  const toScore = useMemo(
    () => view.items.filter((i) => !i.watchedAt).sort((a, b) => SHELF_ORDER[a.slot] - SHELF_ORDER[b.slot]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.items],
  );
  const [signingIn, setSigningIn] = useState<null | "lock" | "suggest">(null);
  const alreadyLocked = toScore.length > 0 && toScore.every((i) => view.myRatings[i.id]);

  const [stage, setStage] = useState<"rate" | "review" | "done">(alreadyLocked ? "done" : "rate");
  const [index, setIndex] = useState(0);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => {
    const d: Draft = {};
    for (const [id, r] of Object.entries(view.myRatings)) d[id] = { score: r.score, note: r.note ?? "" };
    return d;
  });

  // Keep unfinished scores if they close the tab.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
      if (saved && stage === "rate") setDraft((d) => ({ ...saved, ...d }));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    localStorage.setItem(storeKey, JSON.stringify(draft));
  }, [draft, storeKey]);

  const current = toScore[Math.min(index, toScore.length - 1)];
  const scored = toScore.filter((i) => draft[i.id]);
  const set = (patch: Partial<{ score: number; note: string }>) =>
    current && setDraft((d) => ({ ...d, [current.id]: { score: d[current.id]?.score ?? 3, note: d[current.id]?.note ?? "", ...patch } }));

  function next() {
    if (index < toScore.length - 1) setIndex(index + 1);
    else setStage("review");
  }

  async function lockIn(signedIn = !!view.me) {
    if (!signedIn) return setSigningIn("lock");
    setBusy(true);
    try {
      await api("/api/ballot", "POST", {
        owner: view.owner.key,
        ratings: scored.map((i) => ({ itemId: i.id, score: draft[i.id].score, note: draft[i.id].note })),
      });
      localStorage.removeItem(storeKey);
      await reload();
      setStage("done");
      navigator.vibrate?.([15, 40, 25]);
    } catch (e: any) {
      show(e.message);
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <>
      <div className="marquee">
        <div className="kicker">PICK FLICK · {me ? `${me.name.toUpperCase()} IS PICKING` : "YOUR PICKS"}</div>
        <h1>{view.owner.name}&apos;s list</h1>
      </div>
      {signingIn === "suggest" && (
        <Sheet title="Who's suggesting?" onClose={() => setSigningIn(null)}>
            <div>
              <div className="muted small">{view.owner.name} won&apos;t see it&apos;s you until they&apos;ve watched it. Then they can thank you.</div>
            </div>
            <SignIn
              cta="Carry on"
              onDone={async (u) => {
                setSigningIn(null);
                if (u.name_key === view.owner.key) return void (location.href = `/u/${u.name_key}`);
                await reload();
                setAdding(true);
              }}
            />
        </Sheet>
      )}
    </>
  );

  if (toScore.length === 0)
    return (
      <>
        {header}
        <div className="letterboard center">
          <div className="l1">Nothing showing yet</div>
          <div className="l2">Suggest something {view.owner.name} should watch</div>
        </div>
        <button className="btn block" style={{ marginTop: 16 }} onClick={() => (me ? setAdding(true) : setSigningIn("suggest"))}>Suggest a title</button>
        {adding && <Suggest view={view} onClose={() => setAdding(false)} show={show} reload={reload} />}
        <YourTurn view={view} />
        {toast}
      </>
    );

  if (stage === "rate" && current)
    return (
      <>
        {header}
        <p className="center muted small" style={{ margin: "-6px 0 0" }}>
          Flick through and fill the bucket for each one. {view.owner.name} won&apos;t know it was you until they&apos;ve watched it.
        </p>
        {view.owner.lookingFor && (
          <div className="brief" style={{ marginTop: 10 }}>
            <span className="board-font" style={{ color: "var(--gold)", letterSpacing: ".14em" }}>{view.owner.name} is in the mood for</span>
            <span>{view.owner.lookingFor}</span>
          </div>
        )}
        <CoverFlow
          items={toScore}
          index={Math.min(index, toScore.length - 1)}
          onIndex={setIndex}
          badge={(it) => (draft[it.id] ? <span className="rank-no">{draft[it.id].score}</span> : null)}
        />
        <div className="panel stack" style={{ gap: 12 }}>
          <div className="center">
            <span className="chip" style={{ marginBottom: 6 }}>
              {current.slot === "showing" ? "Now Showing" : current.slot === "soon" ? "Coming Soon" : "A friend's recommendation"}
            </span>
            <div className="board-font" style={{ fontSize: 30, lineHeight: 1 }}>{current.title}</div>
            {current.because && <div className="small" style={{ color: "var(--gold)" }}>For fans of {current.because}</div>}
            <div className="muted small">
              {current.year ?? ""} {current.year ? "·" : ""} {current.kind === "series" ? "Series" : "Film"} ·{" "}
              <a href={current.imdbId ? `https://www.imdb.com/title/${current.imdbId}/` : imdbUrl(current.title, current.year)} target="_blank" rel="noreferrer">
                IMDb ↗
              </a>
            </div>
          </div>
          <PopcornMeter value={draft[current.id]?.score ?? null} onChange={(score) => set({ score })} />
          <input
            className="input"
            placeholder="A note for them (optional)"
            value={draft[current.id]?.note ?? ""}
            maxLength={280}
            onChange={(e) => set({ note: e.target.value })}
          />
          <div className="row">
            <button
              className="btn ghost"
              onClick={() => {
                setDraft((d) => {
                  const { [current.id]: _, ...rest } = d;
                  return rest;
                });
                next();
              }}
            >
              Haven&apos;t seen it
            </button>
            <button className="btn block" onClick={next} disabled={!draft[current.id]}>
              {index < toScore.length - 1 ? "Next ›" : "See my ranking"}
            </button>
          </div>
        </div>
        <div className="center" style={{ marginTop: 10 }}>
          <button className="link small" onClick={() => setStage("review")} disabled={!scored.length}>
            {scored.length} of {toScore.length} scored · finish now
          </button>
        </div>
        {toast}
      </>
    );

  if (stage === "review") {
    const ranked = [...scored].sort((a, b) => draft[b.id].score - draft[a.id].score);
    return (
      <>
        {header}
        <div className="letterboard center" style={{ marginBottom: 14 }}>
          <div className="l2">{me ? `${me.name} says` : "You say"} watch</div>
          <div className="l1">{ranked[0]?.title ?? "…"}</div>
          <div className="l2">first</div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          {ranked.map((i, n) => (
            <div key={i.id} className="listrow">
              <span className="pos">{n + 1}</span>
              <Poster title={i.title} poster={i.poster} size="sm" />
              <div>
                <b>{i.title}</b>
                <div>
                  <StarRow value={draft[i.id].score} size={14} />
                </div>
              </div>
              <button className="link small" onClick={() => { setIndex(toScore.indexOf(i)); setStage("rate"); }}>
                Edit
              </button>
            </div>
          ))}
        </div>
        {signingIn === "lock" && !view.me ? (
          <div className="panel stack" style={{ marginTop: 16 }}>
            <div className="center">
              <b>Last step: who are you?</b>
              <div className="muted small">So you can change your scores later and get thanked when {view.owner.name} watches your pick.</div>
            </div>
            <SignIn
              cta="🎟  Lock it in"
              onDone={async (u) => {
                setSigningIn(null);
                if (u.name_key === view.owner.key) return void (location.href = `/u/${u.name_key}`);
                await lockIn(true);
              }}
            />
          </div>
        ) : (
          <button className="btn block" style={{ marginTop: 16 }} disabled={busy || !ranked.length} onClick={() => lockIn()}>
            🎟  Lock it in
          </button>
        )}
        <div className="center" style={{ marginTop: 10 }}>
          <button className="link small" onClick={() => setStage("rate")}>Back</button>
        </div>
        {toast}
      </>
    );
  }

  // done
  return (
    <>
      {header}
      <div className="center stack" style={{ justifyItems: "center" }}>
        <div className="ticket stamp" style={{ padding: "10px 22px" }}>
          <span className="big">✓</span>
          <span className="lbl">
            LOCKED IN
            <br />
            {Object.keys(view.myRatings).length} SCORED
          </span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {view.owner.name} only finds out it was you once they&apos;ve watched it.
        </p>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn ghost block" onClick={() => (me ? setAdding(true) : setSigningIn("suggest"))}>🎁 Suggest a title</button>
        <button className="btn ghost block" onClick={() => setStage("rate")}>Change scores</button>
      </div>
      {adding && <Suggest view={view} onClose={() => setAdding(false)} show={show} reload={reload} />}
      <YourTurn view={view} />
      {toast}
    </>
  );
}

function Suggest({ view, onClose, show, reload }: { view: ListView; onClose: () => void; show: (m: string) => void; reload: () => Promise<void> }) {
  return (
    <AddTitles
      owner={view.owner.key}
      ownerName={view.owner.name}
      isOwner={false}
      ownerTitles={[...view.items].sort((a, b) => (b.myScore ?? 0) - (a.myScore ?? 0) || +!!b.watchedAt - +!!a.watchedAt).map((i) => i.title)}
      brief={view.owner.lookingFor}
      watched={view.items.filter((i) => i.watchedAt).sort((a, b) => (b.myScore ?? 0) - (a.myScore ?? 0)).map((i) => ({ title: i.title, score: i.myScore }))}
      onClose={onClose}
      onAdded={async (n) => {
        await reload();
        show(n ? "Suggested. They won't know it's you until they've watched it 🤫" : "Already on their list");
      }}
    />
  );
}

/** "I do you, you do me": push the friend to make or share their own list. */
function YourTurn({ view }: { view: ListView }) {
  const me = view.me;
  if (!me) return null;
  return (
    <div className="panel stack" style={{ marginTop: 22, gap: 10 }}>
      <div className="board-font" style={{ fontSize: 22, color: "var(--gold)", letterSpacing: ".14em" }}>Your turn</div>
      {me.itemCount === 0 ? (
        <>
          <div>Make your list and {view.owner.name} can score it for you.</div>
          <a className="btn block center" style={{ textDecoration: "none" }} href={`/u/${me.key}`}>Make my list</a>
        </>
      ) : (
        <>
          <div>Send your list to {view.owner.name} and get their picks back.</div>
          <a className="btn block center" style={{ textDecoration: "none" }} href={`/u/${me.key}`}>Go to my list</a>
        </>
      )}
    </div>
  );
}
