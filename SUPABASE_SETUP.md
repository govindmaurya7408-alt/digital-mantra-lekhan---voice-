# Supabase setup

1. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql). It creates the profile and signup trigger, per-user policies for saved mantra pages and custom mantras, and the opt-in public leaderboard with private server-side score/reward tables and ranking RPC. If Supabase was already configured, run the updated script again to add the missing tables, trigger, and function. Existing cloud page lines are seeded once; local-only streak/coin history is not migrated.
2. Enable the Email provider in **Authentication → Providers**. In **Authentication → URL Configuration**, set the production Site URL and allow these redirect paths:
   - `https://your-domain/index.html?view=dashboard` for signup confirmation
   - `https://your-domain/index.html?continue=write` when signup starts from a writing action
   - `https://your-domain/auth.html?mode=reset` for password reset
3. Add these Vercel environment variables and redeploy:
   - `SUPABASE_URL`: the project URL
   - `SUPABASE_ANON_KEY`: the project's anon key or `sb_publishable_` key

   Never use a service-role or `sb_secret_` key for either variable. The config endpoint rejects service-role JWTs and secret keys.
   Keep the Vercel **Root Directory** at the repository root (the folder containing `vercel.json` and `api/`); `dist` is only the static **Output Directory**. Vercel deploys `api/auth-config.js` as the `/api/auth-config` Function, separately from the static files.
4. For local testing, also allow `http://127.0.0.1:3000/index.html?view=dashboard`, `http://127.0.0.1:3000/index.html?continue=write`, and `http://127.0.0.1:3000/auth.html?mode=reset` in Supabase. Create a `.env` file in the project root with the same two variables, then run `npm start`:

   ```powershell
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
   npm start
   ```

   Local startup reads `.env` using Node.js 22.9 or later. The file is ignored by Git. Existing process environment variables take precedence.

The browser receives only the public anon/publishable key. Supabase Auth handles passwords and sessions; profile rows are created by the database trigger. Profiles, saved mantra pages, and custom mantra lists are protected by RLS, so each signed-in user can access only their own rows. The public leaderboard uses `get_leaderboard_snapshot`, which returns only first/last names from opted-in profiles and ranking totals; emails, phone numbers, birth dates, gender, mantra text, and user IDs are not returned. Leaderboard ledger tables have no client read/write grants; saved-page triggers record eligible line changes and issue one-time streak coin rewards on the server.

## Streak data and rewards

The on-page streak dashboard remains browser-local. Versioned keys under `mantraLekhan.streak.v2.*` keep signed-in users' ledgers separated by account ID in that browser; signed-out use has a separate local ledger. Its dates use the device's local calendar, and its values can be edited or cleared by anyone with access to that browser profile.

The public leaderboard is separate and server-backed. Running the schema seeds each existing account's initial mantra total from non-empty lines in its saved Supabase pages. Afterward, database triggers count a line only when a saved page is created or a non-empty line changes; reopening or re-saving unchanged content does not add repetitions. Public leaderboard coin totals start at zero when the schema is applied and use the existing 3-, 7-, 14-, and 30-day bonus schedule as qualifying saved lines are recorded on consecutive database calendar days. Coins are not awarded by opening or refreshing the leaderboard. Local-only historical coin rewards are intentionally not imported because browser storage is editable and cannot be verified.

The leaderboard is public to read without sign-in, but a user's first and last name and ranking are hidden until they choose **Show my name publicly** on the Leaderboard page. They can opt out at any time. Applying the schema and deploying the static site are both required; no new environment variables are needed.
