# Flacon

A fragrance cabinet. Add what you own or want, and each scent is filed by when to wear it.

## Run it

    npm install
    npm run dev

## Deploy to Vercel

Import the repository in Vercel and deploy. No settings are required.

Optional, under Project > Settings > Environment Variables (redeploy afterwards):

- `DATABASE_URL`: Postgres from Neon (Vercel > Storage). Turns on backup and multi-device sync. The table is created on first use.
- `FRAGELLA_API_KEY`: studio bottle photos for scents with no photo elsewhere.

## How it works

- Nothing is built in. `src/server/sources.ts` searches, loads notes, photos and suggestions live, and caches answers.
- `src/lib/scent.ts`: classifier. Notes become accords, accords become moods and seasons. Tune the weight tables here.
- `src/lib/reputation.ts`: well-known scents whose reputation differs from their notes.
- `src/lib/ask.ts`: what to ask suggestions for, and what to wear now.
- `tests/rows.mjs`: sample note lists used only by the tests.
- `src/server/`: outside sources and the Postgres store. Every outside source can fail without breaking the app.
- Data is local-first (browser storage). With a database, devices sync by merging item by item. Keys are stored only as hashes.

## Sources

Search, notes, suggestions: Scento Perfume API. Photos: the link-preview images on Scento perfume pages, then Open Beauty Facts
and Wikimedia Commons, credited and linked on each item. Ask Scento for written permission before any public or commercial launch.
Families follow the Edwards fragrance wheel.
