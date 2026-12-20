import { NextResponse } from "next/server";
import { signIn, signOut } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const res = await signIn(body.name, body.pin, !!body.create);
  return NextResponse.json(res, { status: res.ok || res.needsConfirm ? 200 : 400 });
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true });
}
