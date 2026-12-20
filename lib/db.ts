// Postgres access. Neon (DATABASE_URL) in production; an embedded PGlite
// database in .data/ for local development when DATABASE_URL is unset.
import { neon } from "@neondatabase/serverless";

type Row = Record<string, any>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = `
create table if not exists users (
  id text primary key,
  name text not null,
  name_key text not null unique,
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  looking_for text,
  created_at timestamptz not null default now()
);
create table if not exists items (
  id text primary key,
  owner_id text not null references users(id),
  title text not null,
  year int,
  kind text not null check (kind in ('movie','series')),
  added_by text not null references users(id),
  created_at timestamptz not null default now(),
  watched_at timestamptz,
  my_score numeric(2,1),
  deleted boolean not null default false,
  because text,
  poster text,
  imdb_id text,
  slot text not null default 'showing' check (slot in ('showing','soon','inbox'))
);
create index if not exists items_owner on items(owner_id);
create table if not exists ratings (
  item_id text not null references items(id),
  voter_id text not null references users(id),
  score numeric(2,1) not null check (score >= 0.5 and score <= 5),
  note text,
  updated_at timestamptz not null default now(),
  primary key (item_id, voter_id)
);
create index if not exists ratings_voter on ratings(voter_id);
create table if not exists messages (
  id text primary key,
  from_id text not null references users(id),
  to_id text not null references users(id),
  item_id text references items(id),
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_to on messages(to_id, created_at);
alter table users add column if not exists looking_for text;
alter table items add column if not exists slot text not null default 'showing';
`;

let ready: Promise<Query> | null = null;

async function init(): Promise<Query> {
  let q: Query;
  if (process.env.DATABASE_URL) {
    const sql = neon(process.env.DATABASE_URL);
    q = (text, params = []) => sql.query(text, params) as Promise<Row[]>;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    (await import("fs")).mkdirSync("./.data", { recursive: true });
    const g = globalThis as any;
    g.__pglite ??= new PGlite("./.data/pg");
    const db = g.__pglite;
    q = async (text, params = []) => (await db.query(text, params)).rows as Row[];
  }
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await q(stmt);
  return q;
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  ready ??= init().catch((e) => {
    ready = null;
    throw e;
  });
  const q = await ready;
  return (await q(text, params)) as T[];
}
