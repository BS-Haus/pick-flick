"use client";
import { useState } from "react";
import { HeroReel } from "./HeroReel";
import { SignIn } from "./SignIn";
import { Logo } from "./Logo";

const STEPS = [
  { n: "1", t: "Add your list" },
  { n: "2", t: "Friends vote" },
  { n: "3", t: "Watch the winner" },
];

/** Two screens: a welcome that sells it in a glance, then sign-up on its own. */
export function Landing() {
  const [screen, setScreen] = useState<"welcome" | "join">("welcome");
  const [step, setStep] = useState<"name" | "pin" | "confirm">("name");

  if (screen === "join")
    return (
      <div className="onb onb-join" key="join">
        <div className="row between">
          <button className="icon-btn" aria-label="Back" onClick={() => setScreen("welcome")}>‹</button>
          <div className="onb-dots" aria-label={`Step ${step === "name" ? 1 : 2} of 2`}>
            <span className={step === "name" ? "on" : ""} />
            <span className={step !== "name" ? "on" : ""} />
          </div>
          <span style={{ width: 36 }} />
        </div>
        <SignIn page cta="Next" onStep={setStep} onDone={(u) => (location.href = `/u/${u.name_key}`)} />
      </div>
    );

  return (
    <div className="onb onb-welcome" key="welcome">
      <div className="center"><Logo /></div>
      <HeroReel rows={1} />
      <div className="stack center" style={{ gap: 18, justifyItems: "center" }}>
        <h1 className="display">Your friends pick what you watch next.</h1>
        <ol className="onb-steps">
          {STEPS.map((s) => (
            <li key={s.n}>
              <span className="n">{s.n}</span>
              {s.t}
            </li>
          ))}
        </ol>
        <button className="btn block lg" onClick={() => setScreen("join")}>Get started</button>
        <p className="small faint center" style={{ margin: 0 }}>Been here before? Same button, same name.</p>
      </div>
    </div>
  );
}
