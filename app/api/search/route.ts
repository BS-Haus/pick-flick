import { NextResponse } from "next/server";

// Title search with posters, via IMDb's public suggestion feed (no key needed).
type Hit = { imdbId: string; title: string; year: number | null; kind: "movie" | "series"; poster: string | null; extra: string };

const KINDS: Record<string, "movie" | "series" | undefined> = {
  movie: "movie", tvMovie: "movie", video: "movie", short: "movie",
  tvSeries: "series", tvMiniSeries: "series",
};

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase().slice(0, 60) ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  const slug = q.replace(/[^a-z0-9 ]/g, "").trim();
  if (!slug) return NextResponse.json({ results: [] });
  try {
    const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(slug)}.json?includeVideos=0`, {
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const results: Hit[] = (data.d ?? [])
      .filter((d: any) => /^tt\d+$/.test(d.id) && KINDS[d.qid])
      .slice(0, 8)
      .map((d: any) => ({
        imdbId: d.id,
        title: d.l,
        year: d.y ?? null,
        kind: KINDS[d.qid]!,
        // Ask the CDN for a small poster
        poster: d.i?.imageUrl ? d.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_QL75_UX300_.jpg") : null,
        extra: d.s ?? "",
      }));
    return NextResponse.json({ results }, { headers: { "cache-control": "public, max-age=3600" } });
  } catch {
    return NextResponse.json({ results: [], offline: true });
  }
}
