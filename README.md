# Pick Flick

Put up your watchlist. Friends score each title out of 5 (popcorn bucket, halves allowed).
You get a leaderboard and find out who recommended what only after you've watched it.

- Sign in with a name + 4-digit code (new name = new account)
- Films and Series tabs, Cover Flow leaderboard, Surprise me
- Friends: Cover Flow → fill the bucket → review → lock it in → "your turn"
- Anonymous suggestions ("if you liked X…"), revealed once watched, then say thanks
- Title search with posters (IMDb suggestion feed), photo-of-your-watchlist import (Claude)

## Environment

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres. Without it, local dev uses an embedded database in `.data/`. Tables are created automatically. |
| `SESSION_SECRET` | Signing login cookies. Any long random string. |
| `ANTHROPIC_API_KEY` | Optional: photo import. Without it the button explains it's off. |

## Run

    npm install
    npm run dev
