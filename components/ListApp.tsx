"use client";
import { useCallback, useState } from "react";
import type { ListView } from "@/lib/view";
import { OwnerView } from "./OwnerView";
import { FriendView } from "./FriendView";

// Guests go straight to scoring; they only sign in when they lock it in.
export function ListApp({ initial }: { initial: ListView }) {
  const [view, setView] = useState(initial);
  const reload = useCallback(async () => {
    const r = await fetch(`/api/list/${initial.owner.key}`, { cache: "no-store" });
    if (r.ok) setView(await r.json());
  }, [initial.owner.key]);

  return view.isOwner ? <OwnerView view={view} reload={reload} /> : <FriendView view={view} reload={reload} />;
}
