"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./ui";
import { tick } from "@/lib/spring";

type Step = "name" | "pin" | "confirm";

/**
 * One thing at a time. Your name first. Then a PIN pad: a returning name types its code
 * once to sign in; a new name picks a code, then types it again to confirm it.
 */
export function SignIn({
  onDone,
  cta = "Let's go",
  page = false,
  onStep,
}: {
  onDone: (user: { name: string; name_key: string }) => void;
  cta?: string;
  /** Full-screen onboarding: big titles, and the name field takes focus. */
  page?: boolean;
  onStep?: (step: "name" | "pin" | "confirm") => void;
}) {
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState("");
  const [exists, setExists] = useState(false);
  const [pin, setPin] = useState("");
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const padRef = useRef<HTMLDivElement>(null);
  useEffect(() => onStep?.(step), [step, onStep]);
  useEffect(() => {
    if (step !== "name" && !page) padRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [step]);

  async function toPin() {
    if (name.trim().length < 2) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/auth?name=${encodeURIComponent(name.trim())}`).then((r) => r.json());
      setExists(!!r.exists);
      setPin("");
      setFirst("");
      setError("");
      setStep("pin");
    } catch {
      setError("Couldn't reach Pick Flick. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function fail(msg: string) {
    setError(msg);
    setPin("");
    setShake((n) => n + 1);
    tick([20, 40, 20]);
  }

  // Four digits in: act on them.
  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    (async () => {
      if (step === "pin" && !exists) {
        setFirst(pin);
        setPin("");
        setError("");
        setStep("confirm");
        return;
      }
      if (step === "confirm" && pin !== first) {
        setFirst("");
        setStep("pin");
        return fail("Those didn't match. Pick your code again.");
      }
      setBusy(true);
      try {
        const r = await api("/api/auth", "POST", { name, pin, create: !exists });
        if (r.needsConfirm) {
          // Someone took the name in the meantime; treat it as a sign-in.
          setExists(true);
          setStep("pin");
          fail("That name's taken. Enter its code, or go back and pick another name.");
        } else onDone(r.user);
      } catch (e: any) {
        setStep("pin");
        fail(e.message || "Wrong code. Try again.");
      } finally {
        setBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  if (step === "name")
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          toPin();
        }}
      >
        {page ? (
          <>
            <div className="stack" style={{ gap: 6 }}>
              <h1 className="display" style={{ fontSize: 34 }}>What&apos;s your name?</h1>
              <p className="muted" style={{ margin: 0 }}>It&apos;s what friends see when you thank them.</p>
            </div>
            <input className="input lg" placeholder="Your name" aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} autoFocus />
          </>
        ) : (
          <label className="stack" style={{ gap: 8 }}>
            <span className="eyebrow">What&apos;s your name?</span>
            <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
          </label>
        )}
        <button className={`btn block ${page ? "lg" : ""}`} disabled={busy || name.trim().length < 2}>
          {cta === "Let's go" ? "Next" : cta}
        </button>
        {error && <p className="error center">{error}</p>}
      </form>
    );

  const heading =
    step === "confirm" ? "Enter it again to confirm" : exists ? `Welcome back, ${name.trim()}` : "Pick a 4-digit code";
  const sub =
    step === "confirm" ? "So you know you've got it." : exists ? "Enter your code." : "It saves your picks. You'll use it to get back in.";

  return (
    <div ref={padRef} className="stack center" style={{ justifyItems: "center", gap: 16 }}>
      <div>
        {page ? <h1 className="display" style={{ fontSize: 30 }}>{heading}</h1> : <div className="title">{heading}</div>}
        <div className="small muted" style={{ marginTop: 4 }}>{sub}</div>
      </div>
      <div key={shake} className={`dots ${shake ? "shake" : ""}`} aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i < pin.length ? "on" : ""} />
        ))}
      </div>
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
      <PinPad
        disabled={busy}
        onDigit={(d) => setPin((p) => (p.length < 4 ? p + d : p))}
        onBack={() => setPin((p) => p.slice(0, -1))}
      />
      <button
        className="link small"
        onClick={() => {
          setStep("name");
          setError("");
        }}
      >
        Not {name.trim()}? Change name
      </button>
    </div>
  );
}

function PinPad({ onDigit, onBack, disabled }: { onDigit: (d: string) => void; onBack: () => void; disabled?: boolean }) {
  // Hardware keyboards work too.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) onDigit(e.key);
      if (e.key === "Backspace") onBack();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onDigit, onBack]);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <div className="pinpad">
      {keys.map((k, i) =>
        k === "" ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={k === "⌫" ? "Delete" : k}
            className={k === "⌫" ? "key back" : "key"}
            onClick={() => {
              tick(5);
              k === "⌫" ? onBack() : onDigit(k);
            }}
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}
