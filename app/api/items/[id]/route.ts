import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { itemOwner, moveItem, updateItem } from "@/lib/data";

// Owner-only: mark watched, score it yourself, switch movie/series, remove.
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if ((await itemOwner(id)) !== me.id) return NextResponse.json({ error: "Not your list." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (b.slot === "showing" || b.slot === "soon" || b.slot === "inbox") {
    const err = await moveItem(me.id, id, b.slot);
    if (err) return NextResponse.json({ error: err }, { status: 409 });
  }
  await updateItem(id, {
    watched: typeof b.watched === "boolean" ? b.watched : undefined,
    myScore: b.myScore === null || typeof b.myScore === "number" ? b.myScore : undefined,
    kind: b.kind,
    deleted: b.deleted === true,
  }, me.id);
  return NextResponse.json({ ok: true });
}
