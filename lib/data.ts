import { query } from "./db";
import { newId } from "./auth";

export type Kind = "movie" | "series";
export type Slot = "showing" | "soon" | "inbox";
export const SHELF_SIZE = 5;

export interface Rating {
  voter: string | null; // hidden (null) until the owner has watched it
  voterKey: string | null;
  score: number;
  note: string | null;
}

export interface RankedItem {
  id: string;
  title: string;
  year: number | null;
  kind: Kind;
  addedBy: string | null; // hidden for friends' suggestions until watched
  addedByKey: string | null;
  suggested: boolean;
  because: string | null; // "if you liked X" from the suggester
  poster: string | null;
  imdbId: string | null;
  slot: Slot;
  createdAt: string;
  watchedAt: string | null;
  myScore: number | null; // owner's own score once watched
  avg: number | null; // friends' average out of 5
  ratings: Rating[];
}

export interface Owner {
  id: string;
  name: string;
  name_key: string;
  looking_for: string | null;
}

export const cleanTitle = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const clampScore = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.max(0.5, Math.min(5, n)) * 2) / 2 : null;
};

// Only keep poster images from IMDb's image CDN.
const posterUrl = (u: unknown) => {
  const s = String(u ?? "");
  return /^https:\/\/m\.media-amazon\.com\/images\/[\w@.,%-\/]+$/.test(s) ? s : null;
};

export async function getOwner(key: string) {
  const [u] = await query<Owner>("select id, name, name_key, looking_for from users where name_key = $1", [key]);
  return u ?? null;
}

/**
 * The leaderboard: titles ordered by friends' average score.
 * Who rated or suggested what stays secret until the owner marks it watched,
 * and is never shown to anyone but the owner.
 */
export async function getRanked(
  ownerId: string,
  viewerId: string | null,
): Promise<{ items: RankedItem[]; raters: number }> {
  const isOwner = viewerId === ownerId;
  const items = await query<any>(
    `select i.id, i.title, i.year, i.kind, i.added_by as added_by_id, a.name as added_by, a.name_key as added_by_key,
            i.created_at, i.watched_at, i.my_score, i.because, i.poster, i.imdb_id, i.slot
       from items i join users a on a.id = i.added_by
      where i.owner_id = $1 and not i.deleted`,
    [ownerId],
  );
  const rows = await query<any>(
    `select r.item_id, r.score, r.note, r.voter_id, u.name as voter, u.name_key as voter_key
       from ratings r join items i on i.id = r.item_id join users u on u.id = r.voter_id
      where i.owner_id = $1 and not i.deleted and r.voter_id <> i.owner_id
      order by r.updated_at`,
    [ownerId],
  );
  const byId = new Map<string, RankedItem>();
  const watched = new Set(items.filter((i) => i.watched_at).map((i) => i.id));
  const reveal = (itemId: string) => isOwner && watched.has(itemId);
  for (const i of items) {
    const suggested = i.added_by_id !== ownerId;
    const showAdder = !suggested || reveal(i.id);
    byId.set(i.id, {
      id: i.id,
      title: i.title,
      year: num(i.year),
      kind: i.kind,
      addedBy: showAdder ? i.added_by : null,
      addedByKey: showAdder ? i.added_by_key : null,
      suggested,
      because: i.because ?? null,
      poster: i.poster ?? null,
      imdbId: i.imdb_id ?? null,
      slot: i.slot,
      createdAt: new Date(i.created_at).toISOString(),
      watchedAt: i.watched_at ? new Date(i.watched_at).toISOString() : null,
      myScore: num(i.my_score),
      avg: null,
      ratings: [],
    });
  }
  const raters = new Set<string>();
  for (const r of rows) {
    const it = byId.get(r.item_id);
    if (!it) continue;
    raters.add(r.voter_id);
    const show = reveal(r.item_id) || r.voter_id === viewerId;
    it.ratings.push({ voter: show ? r.voter : null, voterKey: show ? r.voter_key : null, score: Number(r.score), note: r.note });
  }
  // Non-owners only see their own notes.
  if (!isOwner) for (const it of byId.values()) for (const r of it.ratings) if (!r.voter) r.note = null;
  for (const it of byId.values())
    if (it.ratings.length)
      it.avg = Math.round((it.ratings.reduce((s, r) => s + r.score, 0) / it.ratings.length) * 10) / 10;
  const ranked = [...byId.values()].sort(
    (a, b) =>
      (b.avg ?? -1) - (a.avg ?? -1) ||
      b.ratings.length - a.ratings.length ||
      a.createdAt.localeCompare(b.createdAt),
  );
  return { items: ranked, raters: raters.size };
}

export async function getMyRatings(ownerId: string, voterId: string) {
  const rows = await query<{ item_id: string; score: string; note: string | null }>(
    `select r.item_id, r.score, r.note from ratings r join items i on i.id = r.item_id
      where i.owner_id = $1 and r.voter_id = $2 and not i.deleted`,
    [ownerId, voterId],
  );
  return Object.fromEntries(rows.map((r) => [r.item_id, { score: Number(r.score), note: r.note }])) as Record<
    string,
    { score: number; note: string | null }
  >;
}

/** Lock in a friend's ratings for someone's list in one go. */
export async function lockIn(
  ownerId: string,
  voterId: string,
  ratings: { itemId: unknown; score: unknown; note?: unknown }[],
) {
  const valid = new Set(
    (await query<{ id: string }>("select id from items where owner_id = $1 and not deleted", [ownerId])).map((r) => r.id),
  );
  let saved = 0;
  for (const r of ratings.slice(0, 200)) {
    const itemId = String(r.itemId ?? "");
    const score = clampScore(r.score);
    if (!valid.has(itemId) || score === null) continue;
    const note = cleanTitle(r.note).slice(0, 280) || null;
    await query(
      `insert into ratings (item_id, voter_id, score, note) values ($1,$2,$3,$4)
       on conflict (item_id, voter_id) do update set score = excluded.score, note = excluded.note, updated_at = now()`,
      [itemId, voterId, score, note],
    );
    saved++;
  }
  return saved;
}

export async function addItems(
  ownerId: string,
  addedBy: string,
  raw: { title: unknown; year?: unknown; kind?: unknown; because?: unknown; poster?: unknown; imdbId?: unknown; watched?: unknown }[],
) {
  const existing = await query<{ title: string }>(
    "select title from items where owner_id = $1 and not deleted",
    [ownerId],
  );
  const seen = new Set(existing.map((e) => e.title.toLowerCase()));
  const counts = await shelfCounts(ownerId);
  let added = 0;
  for (const r of raw.slice(0, 40)) {
    const title = cleanTitle(r.title);
    if (!title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    const y = Number(r.year);
    const year = Number.isInteger(y) && y > 1880 && y < 2100 ? y : null;
    const kind = r.kind === "series" ? "series" : "movie";
    const mine = addedBy === ownerId;
    const watched = mine && r.watched === true;
    // Now Showing is the top 5. While it has room, anything new fills it, friends'
    // recommendations included: an empty Now Showing is you asking friends to fill it.
    // Once it's full, your own titles join the queue (Coming Soon, no limit) and
    // friends' recommendations wait for you to accept them.
    let slot: Slot = mine ? "soon" : "inbox";
    if (!watched && counts[kind].showing < SHELF_SIZE) slot = "showing";
    if (watched) slot = "soon";
    else counts[kind][slot]++;
    await query(
      "insert into items (id, owner_id, title, year, kind, added_by, created_at, because, poster, imdb_id, slot, watched_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",
      [newId(), ownerId, title, year, kind, addedBy, new Date(Date.now() + added).toISOString(),
        addedBy !== ownerId ? cleanTitle(r.because) || null : null,
        posterUrl(r.poster), /^tt\d{5,10}$/.test(String(r.imdbId ?? "")) ? String(r.imdbId) : null, slot,
        watched ? new Date(Date.now() + added).toISOString() : null],
    );
    added++;
  }
  return added;
}

export async function itemOwner(itemId: string) {
  const [r] = await query<{ owner_id: string }>("select owner_id from items where id = $1 and not deleted", [itemId]);
  return r?.owner_id ?? null;
}

async function shelfCounts(ownerId: string) {
  const rows = await query<{ kind: Kind; slot: Slot; n: string }>(
    `select kind, slot, count(*) as n from items
      where owner_id = $1 and not deleted and watched_at is null group by kind, slot`,
    [ownerId],
  );
  const c = { movie: { showing: 0, soon: 0, inbox: 0 }, series: { showing: 0, soon: 0, inbox: 0 } };
  for (const r of rows) c[r.kind][r.slot] = Number(r.n);
  return c;
}

/** Keep Now Showing full: pull the best-scored Coming Soon titles up. */
async function refillShowing(ownerId: string) {
  const counts = await shelfCounts(ownerId);
  for (const kind of ["movie", "series"] as const) {
    const room = SHELF_SIZE - counts[kind].showing;
    if (room <= 0) continue;
    await query(
      `update items set slot = 'showing' where id in (
         select i.id from items i left join ratings r on r.item_id = i.id
          where i.owner_id = $1 and i.kind = $2 and i.slot = 'soon' and not i.deleted and i.watched_at is null
          group by i.id, i.created_at order by coalesce(avg(r.score), 0) desc, i.created_at limit $3)`,
      [ownerId, kind, room],
    );
  }
}

/** Move a title between shelves. Only Now Showing has a limit. Returns an error message if it's full. */
export async function moveItem(ownerId: string, itemId: string, slot: Slot): Promise<string | null> {
  const [it] = await query<{ kind: Kind; slot: Slot }>("select kind, slot from items where id = $1", [itemId]);
  if (!it || it.slot === slot) return null;
  if (slot === "showing") {
    const counts = await shelfCounts(ownerId);
    if (counts[it.kind].showing >= SHELF_SIZE) return "Now Showing is full. Watch one or move one down first.";
  }
  await query("update items set slot = $2 where id = $1", [itemId, slot]);
  await refillShowing(ownerId);
  return null;
}

export async function setLookingFor(ownerId: string, text: unknown) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || null;
  await query("update users set looking_for = $2 where id = $1", [ownerId, t]);
}

export async function updateItem(
  itemId: string,
  patch: { watched?: boolean; myScore?: number | null; kind?: Kind; deleted?: boolean },
  ownerId?: string,
) {
  if (patch.watched !== undefined)
    await query("update items set watched_at = $2 where id = $1", [itemId, patch.watched ? new Date().toISOString() : null]);
  if (patch.myScore !== undefined)
    await query("update items set my_score = $2 where id = $1", [itemId, patch.myScore === null ? null : clampScore(patch.myScore)]);
  if (patch.kind === "movie" || patch.kind === "series")
    await query("update items set kind = $2 where id = $1", [itemId, patch.kind]);
  if (patch.deleted) await query("update items set deleted = true where id = $1", [itemId]);
  if (ownerId && (patch.watched || patch.deleted)) await refillShowing(ownerId);
}

export interface Friend {
  name: string;
  name_key: string;
  theyRatedMine: boolean;
  iRatedTheirs: boolean;
  toRate: number; // their unwatched titles I haven't rated yet
}

/** Everyone connected to me through ratings, either direction. */
export async function getFriends(userId: string): Promise<Friend[]> {
  const rows = await query<any>(
    `with links as (
        select i.owner_id as friend_id, true as mine_to_them, false as them_to_mine
          from ratings r join items i on i.id = r.item_id
         where r.voter_id = $1 and i.owner_id <> $1
        union all
        select r.voter_id, false, true
          from ratings r join items i on i.id = r.item_id
         where i.owner_id = $1 and r.voter_id <> $1
     )
     select u.name, u.name_key, bool_or(l.them_to_mine) as they_rated_mine, bool_or(l.mine_to_them) as i_rated_theirs,
            (select count(*) from items i where i.owner_id = u.id and not i.deleted and i.watched_at is null
               and not exists (select 1 from ratings r where r.item_id = i.id and r.voter_id = $1))::int as to_rate
       from links l join users u on u.id = l.friend_id
      group by u.id, u.name, u.name_key
      order by to_rate desc, u.name`,
    [userId],
  );
  return rows.map((r) => ({
    name: r.name,
    name_key: r.name_key,
    theyRatedMine: r.they_rated_mine,
    iRatedTheirs: r.i_rated_theirs,
    toRate: Number(r.to_rate),
  }));
}

export async function countItems(ownerId: string) {
  const [r] = await query<{ n: string }>("select count(*) as n from items where owner_id = $1 and not deleted", [ownerId]);
  return Number(r?.n ?? 0);
}

/** Owner says thanks to someone who rated or suggested a title they've now watched. */
export async function sendThanks(ownerId: string, itemId: string, toKey: string, body: string) {
  const [it] = await query<any>(
    "select id, owner_id, watched_at, added_by from items where id = $1 and not deleted",
    [itemId],
  );
  if (!it || it.owner_id !== ownerId) return "Not your title.";
  if (!it.watched_at) return "Mark it watched first.";
  const to = await getOwner(toKey);
  if (!to || to.id === ownerId) return "Who's that?";
  const [link] = await query(
    "select 1 from ratings where item_id = $1 and voter_id = $2 union select 1 from items where id = $1 and added_by = $2",
    [itemId, to.id],
  );
  if (!link) return "They didn't rate or suggest this one.";
  const text = String(body ?? "").replace(/\s+/g, " ").trim().slice(0, 280);
  if (!text) return "Write something.";
  await query("insert into messages (id, from_id, to_id, item_id, body) values ($1,$2,$3,$4,$5)", [
    newId(), ownerId, to.id, itemId, text,
  ]);
  return null;
}

export interface Message {
  id: string;
  from: string;
  fromKey: string;
  title: string | null;
  body: string;
  createdAt: string;
  unread: boolean;
}

export async function getInbox(userId: string): Promise<Message[]> {
  const rows = await query<any>(
    `select m.id, u.name, u.name_key, i.title, m.body, m.created_at, m.read_at
       from messages m join users u on u.id = m.from_id left join items i on i.id = m.item_id
      where m.to_id = $1 order by m.created_at desc limit 50`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    from: r.name,
    fromKey: r.name_key,
    title: r.title,
    body: r.body,
    createdAt: new Date(r.created_at).toISOString(),
    unread: !r.read_at,
  }));
}

export async function markInboxRead(userId: string) {
  await query("update messages set read_at = now() where to_id = $1 and read_at is null", [userId]);
}
