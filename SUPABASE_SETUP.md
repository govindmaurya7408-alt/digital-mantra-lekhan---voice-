# Supabase setup

1. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql). It creates the profile table and signup trigger, plus per-user RLS policies for profiles, saved mantra pages, and custom mantras. If Supabase was already configured, run the updated script again to add the custom-mantra table and its policies.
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

The browser receives only the public anon/publishable key. Supabase Auth handles passwords and sessions; profile rows are created by the database trigger. Profiles, saved mantra pages, and custom mantra lists are protected by RLS, so each signed-in user can access only their own rows. Unfinished drafts remain in browser storage.

## Streak data and rewards

The streak dashboard is browser-local. Versioned keys under `mantraLekhan.streak.v2.*` keep signed-in users' ledgers separated by account ID in that browser; signed-out use has a separate local ledger. Dates use the device's local calendar. The ledger records a line the first time a non-empty writing line is entered and its draft is saved for that page line on that local date, and it does not backfill older saved pages. Data is not synchronized to Supabase or other devices and can be edited or cleared by anyone with access to that browser profile.

This project currently has no coins wallet or unlock-card implementation. Streak coin bonuses and milestone achievements are therefore recorded and shown in the streak dashboard only; they do not alter any existing balance or unlock state.

For cross-device synchronization or tamper-resistant rewards, add per-user streak activity and reward-ledger tables plus a transactional, authenticated Supabase RPC that validates calendar dates, line-event idempotency, streak progression, and one-time milestone claims server-side. Keep direct client writes to those tables disabled with RLS; the current local ledger is not suitable for real-value rewards.
