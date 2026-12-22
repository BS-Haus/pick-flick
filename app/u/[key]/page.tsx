import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/auth";
import { getOwner } from "@/lib/data";
import { loadListView } from "@/lib/view";
import { ListApp } from "@/components/ListApp";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const owner = await getOwner((await params).key);
  return owner
    ? { title: `What should ${owner.name} watch next? · Pick Flick`, description: `Score ${owner.name}'s watchlist. It takes about a minute.` }
    : { title: "Pick Flick" };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const view = await loadListView((await params).key, await currentUser());
  if (!view) notFound();
  return (
    <main className="wrap">
      <header className="topbar">
        <a href="/" aria-label="Pick Flick home">
          <Logo size={26} />
        </a>
      </header>
      <ListApp initial={view} />
    </main>
  );
}
