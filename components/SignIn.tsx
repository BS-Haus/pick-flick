"use client";
import { useState } from "react";
import { api } from "./ui";

/** Name + 4-digit code. New name → confirm → account. Existing name → sign in. */
export function SignIn({ onDone, cta = "Let's go" }: { onDone: (user: { name: string; name_key: string }) => void; cta?: string }) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(create = false) {
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth", "POST", { name, pin, create });
      if (r.needsConfirm) setConfirm(true);
      else onDone(r.user);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (confirm)
    return (
      <div className="stack center">
        <p style={{ margin: 0 }}>
          New here? We&apos;ll make <b>{name.trim()}</b> with code <b>{pin}</b>.
          <br />
          <span className="muted small">Remember the code. It&apos;s how you get back in.</span>
        </p>
        <button className="btn block" disabled={busy} onClick={() => go(true)}>
          Create my account
        </button>
        <button className="link" onClick={() => setConfirm(false)}>
          Wait, I already have one
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    );

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={30} />
      <input
        className="input pin"
        placeholder="••••"
        inputMode="numeric"
        pattern="\d{4}"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
        aria-label="4-digit code"
        autoComplete="one-time-code"
      />
      <button className="btn block" disabled={busy || name.trim().length < 2 || pin.length !== 4}>
        {cta}
      </button>
      <p className="muted small center" style={{ margin: 0 }}>
        New? Pick any 4 digits. Been here before? Use the same name and code.
      </p>
      {error && <p className="error center">{error}</p>}
    </form>
  );
}
