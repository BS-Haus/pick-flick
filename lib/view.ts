import type { User } from "./auth";
import { countItems, getFriends, getInbox, getMyRatings, getOwner, getRanked, type Friend, type Message, type RankedItem } from "./data";

export interface ListView {
  owner: { name: string; key: string; lookingFor: string | null };
  me: { name: string; key: string; itemCount: number } | null;
  isOwner: boolean;
  items: RankedItem[];
  raters: number;
  myRatings: Record<string, { score: number; note: string | null }>;
  friends: Friend[];
  inbox: Message[];
}

export async function loadListView(key: string, me: User | null): Promise<ListView | null> {
  const owner = await getOwner(key);
  if (!owner) return null;
  const isOwner = me?.id === owner.id;
  const [{ items, raters }, myRatings, friends, inbox, myCount] = await Promise.all([
    getRanked(owner.id, me?.id ?? null),
    me && !isOwner ? getMyRatings(owner.id, me.id) : Promise.resolve({}),
    isOwner ? getFriends(owner.id) : Promise.resolve([]),
    isOwner ? getInbox(owner.id) : Promise.resolve([]),
    me ? countItems(me.id) : Promise.resolve(0),
  ]);
  return {
    owner: { name: owner.name, key: owner.name_key, lookingFor: owner.looking_for },
    me: me ? { name: me.name, key: me.name_key, itemCount: myCount } : null,
    isOwner,
    items,
    raters,
    myRatings,
    friends,
    inbox,
  };
}
