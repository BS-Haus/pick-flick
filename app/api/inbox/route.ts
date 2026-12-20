import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { markInboxRead } from "@/lib/data";

export async function POST() {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await markInboxRead(me.id);
  return NextResponse.json({ ok: true });
}
