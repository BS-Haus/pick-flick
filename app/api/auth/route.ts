import { NextResponse } from "next/server";
import { cleanName, nameKey, signIn, signOut } from "@/lib/auth";
import { query } from "@/lib/db";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const res = await signIn(body.name, body.pin, !!body.create);
  return NextResponse.json(res, { status: res.ok || res.needsConfirm ? 200 : 400 });
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true });
}

// Is this name taken? Decides whether the next step is "sign in" or "pick a code".
export async function GET(req: Request) {
  const name = cleanName(new URL(req.url).searchParams.get("name"));
  if (name.length < 2) return NextResponse.json({ exists: false });
  const rows = await query("select 1 from users where name_key = $1", [nameKey(name)]);
  return NextResponse.json({ exists: rows.length > 0 });
}
