"use client";
import { useCallback, useState } from "react";
import type { ListView } from "@/lib/view";
import { OwnerView } from "./OwnerView";
import { FriendView } from "./FriendView";
import { SignIn } from "./SignIn";

export function ListApp({ initial }: { initial: ListView }) {
  const [view, setView] = useState(initial);
  const reload = useCallback(async () => {
    const r = await fetch(`/api/list/${initial.owner.key}`, { cache: "no-store" });
    if (r.ok) setView(await r.json());
  }, [initial.owner.key]);

  if (!view.me)
    return (
      <>
        <div className="marquee">
          <div className="kicker">PICK FLICK</div>
          <h1>{view.owner.name} needs your picks</h1>
        </div>
        <div className="letterboard center" style={{ marginBottom: 18 }}>
          <div className="l2">What should</div>
          <div className="l1">{view.owner.name} watch next?</div>
          <div className="l2">{view.items.filter((i) => !i.watchedAt).length} titles · about a minute</div>
        </div>
        <div className="panel">
          <SignIn cta="Start picking" onDone={reload} />
        </div>
      </>
    );

  return view.isOwner ? <OwnerView view={view} reload={reload} /> : <FriendView view={view} reload={reload} />;
}
