import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { addItems, getOwner } from "@/lib/data";

// Add titles to someone's list (your own, or a suggestion on a friend's).
export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const owner = body.owner ? await getOwner(String(body.owner)) : me;
  if (!owner) return NextResponse.json({ error: "List not found." }, { status: 404 });
  const items = Array.isArray(body.items) ? body.items : [];
  const added = await addItems(owner.id, me.id, items);
  return NextResponse.json({ ok: true, added });
}
