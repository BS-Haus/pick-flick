import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { sendThanks } from "@/lib/data";

export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const err = await sendThanks(me.id, String(b.itemId ?? ""), String(b.to ?? ""), String(b.body ?? ""));
  return err ? NextResponse.json({ error: err }, { status: 400 }) : NextResponse.json({ ok: true });
}
