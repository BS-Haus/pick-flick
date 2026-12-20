import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getOwner, lockIn } from "@/lib/data";

// A friend locks in their scores (0-10) and notes for someone's list.
export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const owner = await getOwner(String(b.owner ?? ""));
  if (!owner) return NextResponse.json({ error: "List not found." }, { status: 404 });
  if (owner.id === me.id) return NextResponse.json({ error: "Your friends rate your list, not you." }, { status: 400 });
  const saved = await lockIn(owner.id, me.id, Array.isArray(b.ratings) ? b.ratings : []);
  return NextResponse.json({ ok: true, saved });
}
