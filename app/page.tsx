import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { Landing } from "@/components/Landing";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await currentUser();
  if (me) redirect(`/u/${me.name_key}`);
  return (
    <main className="wrap">
      <Landing />
    </main>
  );
}
