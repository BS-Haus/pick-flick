"use client";
import { Poster } from "./ui";
import { SignIn } from "./SignIn";

const STACK = ["Solaris", "Paper Moon", "Night Train"];

export function Landing() {
  return (
    <>
      <div className="hero">
        <div className="eyebrow">Pick Flick</div>
        <h1 className="display">Your friends pick what you watch next.</h1>
        <p>Put up your watchlist. Five friends score it. The best one rises to the top.</p>
      </div>
      <div className="stack-art" aria-hidden>
        {STACK.map((t, i) => (
          <div key={t} style={{ position: "absolute", top: 0, left: "50%", transform: `translateX(-50%) translateX(${(i - 1) * 78}px) rotate(${(i - 1) * 7}deg) translateY(${Math.abs(i - 1) * 14}px)`, zIndex: i === 1 ? 2 : 1 }}>
            <Poster title={t} size="md" />
          </div>
        ))}
      </div>
      <ol className="steps">
        <li><span className="n">1</span><span><b>Add your watchlist.</b> Search, or drop in screenshots.</span></li>
        <li><span className="n">2</span><span><b>Share one link.</b> Friends score your top five in a minute.</span></li>
        <li><span className="n">3</span><span><b>Watch the winner.</b> Who picked it stays secret until you&apos;ve seen it.</span></li>
      </ol>
      <div className="card">
        <SignIn cta="Start my list" onDone={(u) => (location.href = `/u/${u.name_key}`)} />
      </div>
    </>
  );
}
