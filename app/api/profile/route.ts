import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { setLookingFor } from "@/lib/data";

// "In the mood for…" brief that friends see when suggesting.
export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  await setLookingFor(me.id, b.lookingFor);
  return NextResponse.json({ ok: true });
}
