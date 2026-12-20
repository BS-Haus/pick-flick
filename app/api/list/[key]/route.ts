import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { loadListView } from "@/lib/view";

export async function GET(_req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  const view = await loadListView(key, await currentUser());
  if (!view) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(view);
}
