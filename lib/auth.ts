import { createHmac, randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";
import { cookies } from "next/headers";
import { query } from "./db";

export interface User {
  id: string;
  name: string;
  name_key: string;
}

const COOKIE = "wn_session";
const secret = () =>
  process.env.SESSION_SECRET ||
  createHash("sha256").update("watchnext:" + (process.env.DATABASE_URL || "local-dev")).digest("hex");

export const newId = (n = 10) => {
  const abc = "23456789abcdefghjkmnpqrstuvwxyz";
  return Array.from(randomBytes(n), (b) => abc[b % abc.length]).join("");
};

export const nameKey = (s: string) =>
  s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

export const cleanName = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 30);

function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}
function checkPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(pin, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(userId: string) {
  return `${userId}.${createHmac("sha256", secret()).update(userId).digest("base64url")}`;
}
function unsign(token: string | undefined) {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  const id = token.slice(0, i);
  const expected = sign(id);
  return token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected)) ? id : null;
}

export async function currentUser(): Promise<User | null> {
  const id = unsign((await cookies()).get(COOKIE)?.value);
  if (!id) return null;
  const [u] = await query<User>("select id, name, name_key from users where id = $1", [id]);
  return u ?? null;
}

async function setSession(userId: string) {
  (await cookies()).set(COOKIE, sign(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export type SignInResult =
  | { ok: true; user: User; created: boolean }
  | { ok: false; error: string; needsConfirm?: boolean };

/** Name + 4-digit code. Existing name: checks the code. New name: creates it (after confirm). */
export async function signIn(rawName: unknown, rawPin: unknown, create: boolean): Promise<SignInResult> {
  const name = cleanName(rawName);
  const key = nameKey(name);
  const pin = String(rawPin ?? "");
  if (key.length < 2) return { ok: false, error: "Pick a name with at least 2 letters." };
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: "Your code is 4 digits." };

  const [u] = await query<User & { pin_hash: string; failed_attempts: number; locked_until: string | null }>(
    "select * from users where name_key = $1",
    [key],
  );
  if (!u) {
    if (!create) return { ok: false, error: "", needsConfirm: true };
    const user: User = { id: newId(), name, name_key: key };
    try {
      await query("insert into users (id, name, name_key, pin_hash) values ($1,$2,$3,$4)", [
        user.id, name, key, hashPin(pin),
      ]);
    } catch {
      return { ok: false, error: "That name was just taken. Try another." };
    }
    await setSession(user.id);
    return { ok: true, user, created: true };
  }
  if (u.locked_until && new Date(u.locked_until) > new Date())
    return { ok: false, error: "Too many wrong codes. Try again in 15 minutes." };
  if (!checkPin(pin, u.pin_hash)) {
    const fails = u.failed_attempts + 1;
    await query(
      "update users set failed_attempts = $2, locked_until = $3 where id = $1",
      [u.id, fails >= 5 ? 0 : fails, fails >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null],
    );
    return { ok: false, error: `Wrong code for “${u.name}”. That name's taken. If it isn't you, pick another.` };
  }
  await query("update users set failed_attempts = 0, locked_until = null where id = $1", [u.id]);
  await setSession(u.id);
  return { ok: true, user: { id: u.id, name: u.name, name_key: u.name_key }, created: false };
}
