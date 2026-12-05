# Supabase setup

1. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql). It creates the profile and signup trigger, per-user policies for saved mantra pages and custom mantras, the public leaderboard with private server-side score/reward tables and ranking RPC, and private timezone columns with IANA timezone validation. A day now qualifies for a streak after five distinct saved mantra lines; extra lines continue to count without a cap. If Supabase was already configured, run the updated script again to apply the new target and reconcile existing daily progress, along with adding any missing columns, tables, triggers, and functions. Existing cloud page lines are seeded once; local-only streak/coin history is not migrated.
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

The browser receives only the public anon/publishable key. Supabase Auth handles passwords and sessions; profile rows are created by the database trigger. Profiles, saved mantra pages, and custom mantra lists are protected by RLS, so each signed-in user can access only their own rows. The public leaderboard uses `get_leaderboard_snapshot`, which returns only first/last names from opted-in profiles and ranking totals; emails, phone numbers, birth dates, gender, timezone, location, mantra text, and user IDs are not returned. Leaderboard ledger tables have no client read/write grants; saved-page triggers record eligible line changes and issue one-time streak coin rewards on the server.

## Streak data and rewards

The on-page streak dashboard remains browser-local. Versioned keys under `mantraLekhan.streak.v2.*` keep signed-in users' ledgers separated by account ID in that browser; signed-out use has a separate local ledger. Daily dates use the currently selected IANA timezone (the device timezone by default), and local ledger values can be edited or cleared by anyone with access to that browser profile. Signed-in manual timezone preferences are stored privately in `profiles.preferred_timezone`; each saved mantra page records its active timezone in the RLS-protected `mantra_pages.local_timezone`. Server-side daily reward dates use the preferred timezone, then the saved page timezone, and finally the database date as a fallback.

The local clock works without location permission and updates from the browser's timezone and current date. After sign-in, the user can choose **Enable Location** in the timezone prompt; geolocation requires HTTPS (localhost is allowed), and browser/site plus device location permissions must be enabled. The browser requests permission before the coordinates are sent over HTTPS to TimeAPI.io to resolve an IANA timezone. Transient lookup failures are retried; this site does not store coordinates. After the user has enabled location once, a later sign-in refreshes the timezone automatically while browser permission remains granted. Denial keeps the device timezone active and does not block the rest of the site. No manual timezone selector or new environment variables are required. Apply the updated SQL schema before expecting account timezone persistence and timezone-aware server rewards; the client gracefully retains existing page-save behavior if the new page column is not yet available.

## Testing timezone and location

1. For local checks, run `npm test`, `npm run build`, then `npm start` as described above and open `http://localhost:3000`. The clock should use the device timezone without prompting for location.
2. Sign in with an account that has not enabled location. Verify the app shows a location dialog and does not open the browser permission prompt until **Enable Location** is clicked. If granted, verify the displayed clock/date and daily progress use the detected timezone. If denied or unavailable, the device timezone and writing features should remain usable.
3. With browser permission still granted after enabling, reload or sign in again and verify the timezone is refreshed automatically. **Not now** closes the dialog without requesting location; denied browser permission must not cause repeated prompts.
4. With the updated Supabase schema applied, confirm the detected timezone persists for the account after reload and is not shared with another account. Save a mantra page and verify daily server rewards use the selected timezone. Timezone and location must not appear in the public leaderboard.
5. On Vercel, apply the same SQL schema and deploy with the existing `SUPABASE_URL` and public `SUPABASE_ANON_KEY` values. No additional environment variables are needed. Repeat steps 2–4 on the deployed site; the browser permission request is initiated only by the user's **Enable Location** click.

The public leaderboard is separate and server-backed. Running the schema seeds each existing account's initial mantra total from non-empty lines in its saved Supabase pages. Afterward, database triggers count a line only when a saved page is created or a non-empty line changes; reopening or re-saving unchanged content does not add repetitions. Public leaderboard coin totals start at zero when the schema is applied and use the existing 3-, 7-, 14-, and 30-day bonus schedule as qualifying saved lines are recorded on consecutive database calendar days. Coins are not awarded by opening or refreshing the leaderboard. Local-only historical coin rewards are intentionally not imported because browser storage is editable and cannot be verified.

The leaderboard can be read without signing in. When a signed-in user opens the Leaderboard page, the app automatically enables public display of their first and last name and ranking totals. Email and other profile details are not included. Deploy the updated static site for this behavior; no new environment variables or schema changes are required.
