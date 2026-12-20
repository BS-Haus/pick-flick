"use client";
import { Poster } from "./ui";
import { SignIn } from "./SignIn";

const FAN = ["The Long Goodbye", "Night Train", "Paper Moon", "Solaris"];

export function Landing() {
  return (
    <>
      <div className="marquee">
        <div className="kicker">NOW SHOWING</div>
        <h1>Pick Flick</h1>
      </div>
      <div className="fan" aria-hidden>
        {FAN.map((t, i) => (
          <div key={t} className="fan-card" style={{ transform: `translateX(-50%) rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 10}px)`, left: `${30 + i * 13}%` }}>
            <Poster title={t} />
          </div>
        ))}
      </div>
      <div className="letterboard center" style={{ marginBottom: 18 }}>
        <div className="l2">Your friends pick</div>
        <div className="l1">What you watch next</div>
      </div>
      <ol className="steps">
        <li><b>Put up your watchlist.</b> Search it, or snap a photo of it.</li>
        <li><b>Send it to friends.</b> They score each title out of 5 in about a minute.</li>
        <li><b>Watch the winner.</b> You find out who recommended it after you&apos;ve seen it.</li>
      </ol>
      <div className="panel">
        <SignIn cta="Start my list" onDone={(u) => (location.href = `/u/${u.name_key}`)} />
      </div>
    </>
  );
}
