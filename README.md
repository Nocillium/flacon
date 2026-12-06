# Flacon

A fragrance cabinet. Add what you own or want, and each scent is filed by when to wear it.

## Run it

    npm install
    npm run dev

## Deploy to Vercel

Import the repository in Vercel and deploy. No settings are required.

Optional, under Project > Settings > Environment Variables (redeploy afterwards):

- `DATABASE_URL`: Postgres from Neon (Vercel > Storage). Needed for accounts. Tables are created on first use.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`: turn on Google sign-in. The redirect address to register with Google is `https://YOUR-SITE/api/auth/callback/google`. The last one is any 32 or more random characters.
- `FLACON_ADMINS`: comma-separated Google emails that moderate Collections and Events at `/moderation`.
- `FRAGELLA_API_KEY`: studio bottle photos for scents with no photo elsewhere.

## How it works

- Nothing is built in. `src/server/sources.ts` searches, loads notes, photos and suggestions live, and caches answers.
- `src/lib/scent.ts`: classifier. Notes become accords, accords become moods and seasons. Tune the weight tables here.
- `src/lib/reputation.ts`: well-known scents whose reputation differs from their notes.
- `src/lib/ask.ts`: what to ask suggestions for, and what to wear now.
- `tests/rows.mjs`: sample note lists used only by the tests.
- `src/server/salon.ts`: sharing, likes, comments, blocks and reports. Private by default; every read goes through `open()`, and shared fields are listed one by one.
- `src/server/`: outside sources and the Postgres store. Every outside source can fail without breaking the app.
- `src/lib/device.ts`, `src/server/auth.ts`, `src/server/store.ts`: local-first lists, one per account, merged item by item when devices sync. Better Auth handles sign-in. The older `flacon_vaults` table is no longer used.

## Sources

"Dupe of" pairs: a small reviewed list in `src/lib/dupes.ts`; add a line there to teach every user a new one.
Wear calendar: one fragrance per day, stored with the list (`worn` in the cabinet), private, merged per day like items.

Search, notes, suggestions: Scento Perfume API. Photos: the link-preview images on Scento perfume pages, then Open Beauty Facts
and Wikimedia Commons, credited and linked on each item. Ask Scento for written permission before any public or commercial launch.
Families follow the Edwards fragrance wheel.
