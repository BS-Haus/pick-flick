import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { currentUser } from "@/lib/auth";

export const maxDuration = 60;

const Titles = z.object({
  titles: z.array(
    z.object({
      title: z.string(),
      year: z.number().int().nullable(),
      kind: z.enum(["movie", "series"]),
    }),
  ),
});

// Photo or screenshot of a watchlist -> list of titles for the user to confirm.
export async function POST(req: Request) {
  if (!(await currentUser())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: "Photo import isn't switched on yet. Add titles by typing them." }, { status: 503 });

  const { image } = await req.json().catch(() => ({}));
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(image ?? ""));
  if (!m) return NextResponse.json({ error: "Couldn't read that image." }, { status: 400 });
  if (m[2].length > 6_000_000) return NextResponse.json({ error: "Image too large." }, { status: 413 });

  const client = new Anthropic();
  try {
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Titles) },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: m[1] as "image/jpeg", data: m[2] },
            },
            {
              type: "text",
              text:
                "This is a photo or screenshot of someone's watchlist (a streaming app, a notes app, a handwritten list, posters, etc). " +
                "List every film, documentary or TV series you can identify in it, in the order shown. Use the official English title. " +
                "kind is \"series\" for TV shows and docuseries, \"movie\" for films and feature documentaries. " +
                "Give the release year only if it's visible or you're confident which release is meant, otherwise null. " +
                "Ignore app UI text, genres, actor names and anything that isn't a title. If there are none, return an empty list.",
            },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output)
      return NextResponse.json({ error: "Couldn't find any titles in that photo." }, { status: 422 });
    return NextResponse.json({ titles: res.parsed_output.titles.slice(0, 40) });
  } catch (e) {
    console.error("extract failed", e);
    return NextResponse.json({ error: "Photo import failed. Try again or type them in." }, { status: 502 });
  }
}
