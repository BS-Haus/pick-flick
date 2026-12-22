"use client";
import { Poster } from "./ui";

const img = (id: string) => `https://m.media-amazon.com/images/M/${id}._V1_QL75_UX240_.jpg`;

// [title, IMDb image id]
const TOP: [string, string][] = [
  ["Past Lives", "MV5BYjQyMTNhNjUtN2VmYy00NWRhLTkwOTctMGVmNTBmNDIxYjZhXkEyXkFqcGc@"],
  ["Dune: Part Two", "MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@"],
  ["The Bear", "MV5BMjk2NWI5OTctODcwYy00NGRmLWFmN2YtOTZiNzFiYjVlODBkXkEyXkFqcGc@"],
  ["Parasite", "MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@"],
  ["Aftersun", "MV5BZWU5Y2MyZjQtNGVjYi00ZDRkLTk1MGYtYmNlMzI0MTFmNDU2XkEyXkFqcGc@"],
  ["Severance", "MV5BZDI5YzJhODQtMzQyNy00YWNmLWIxMjUtNDBjNjA5YWRjMzExXkEyXkFqcGc@"],
  ["In the Mood for Love", "MV5BN2Q4NjllMDgtOTk2Zi00YzM1LWJmOTMtNmRiZDgyZGJmMjQzXkEyXkFqcGc@"],
  ["Spirited Away", "MV5BNTEyNmEwOWUtYzkyOC00ZTQ4LTllZmUtMjk0Y2YwOGUzYjRiXkEyXkFqcGc@"],
];
const BOTTOM: [string, string][] = [
  ["Arrival", "MV5BMTExMzU0ODcxNDheQTJeQWpwZ15BbWU4MDE1OTI4MzAy"],
  ["Succession", "MV5BYTY4YTVkY2QtMjRmOS00YzliLWIxOWQtMTdkOTVkN2UzODNmXkEyXkFqcGc@"],
  ["Everything Everywhere All at Once", "MV5BOWNmMzAzZmQtNDQ1NC00Nzk5LTkyMmUtNGI2N2NkOWM4MzEyXkEyXkFqcGc@"],
  ["Moonlight", "MV5BNzQxNTIyODAxMV5BMl5BanBnXkFtZTgwNzQyMDA3OTE@"],
  ["Shōgun", "MV5BZmJkMDRjYzEtMWI3Ny00OWE3LWJlNTItMGQ1MTQzMzc3NDY5XkEyXkFqcGc@"],
  ["The Grand Budapest Hotel", "MV5BMzM5NjUxOTEyMl5BMl5BanBnXkFtZTgwNjEyMDM0MDE@"],
  ["Drive My Car", "MV5BOGE5ZWRhYjYtNzVkMS00ZGU3LTg2MTMtODYyMmJlMDMyZjU0XkEyXkFqcGc@"],
  ["Fleabag", "MV5BMjA4MzU5NzQxNV5BMl5BanBnXkFtZTgwOTg3MDA5NzM@"],
];

/** Two rows of artwork drifting in opposite directions. Decorative, so hidden from screen readers. */
export function HeroReel({ rows = 2 }: { rows?: 1 | 2 }) {
  // One row interleaves both lists so neighbours alternate film and series.
  const sets = rows === 1 ? [TOP.flatMap((t, i) => [t, BOTTOM[i]])] : [TOP, BOTTOM];
  return (
    <div className="reel" aria-hidden>
      {sets.map((row, r) => (
        <div key={r} className={`reel-row ${r ? "rev" : ""}`}>
          {/* The row is drawn twice so the loop is seamless. */}
          {[...row, ...row].map(([title, id], i) => (
            <Poster key={i} title={title} poster={img(id)} size="md" />
          ))}
        </div>
      ))}
    </div>
  );
}
