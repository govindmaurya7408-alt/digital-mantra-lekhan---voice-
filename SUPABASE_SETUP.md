# Supabase setup

1. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql). It creates the profile table, signup trigger, and per-user RLS policies.
2. Enable the Email provider in **Authentication → Providers**. In **Authentication → URL Configuration**, set the production Site URL and allow these redirect paths:
   - `https://your-domain/index.html` for signup confirmation
   - `https://your-domain/auth.html?mode=reset` for password reset
3. Add these Vercel environment variables and redeploy:
   - `SUPABASE_URL`: the project URL
   - `SUPABASE_ANON_KEY`: the project's anon key or `sb_publishable_` key

   Never use a service-role or `sb_secret_` key for either variable. The config endpoint rejects service-role JWTs and secret keys.
4. For local testing, also allow `http://127.0.0.1:3000/index.html` and `http://127.0.0.1:3000/auth.html?mode=reset` in Supabase. Create a `.env` file in the project root with the same two variables, then run `npm start`:

   ```powershell
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
   npm start
   ```

   Local startup reads `.env` using Node.js 22.9 or later. The file is ignored by Git. Existing process environment variables take precedence.

The browser receives only the public anon/publishable key. Supabase Auth handles passwords and sessions; profile rows are created by the database trigger and are protected by RLS.
