# Study Tracker
Next.js 14 + Supabase (Auth, Postgres, RLS) + Resend. Deploy on Vercel (free tiers).

## Setup
1. **Supabase**: create a project → SQL Editor → run `supabase/migrations/001_init.sql`. Auth → Providers: keep Email on (enable "Confirm email" for verification). Auth → URL Configuration: add your site URL and `<site>/auth/callback` as redirect URLs.
2. **Resend**: create an API key; verify a sending domain (or use `onboarding@resend.dev`, which only delivers to your own address).
3. **Env vars** (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `REPORT_FROM`, `CRON_SECRET`. Service-role and Resend keys are server-only (used only in `app/api/cron/report`).
4. Local: `npm install && cp .env.example .env.local && npm run dev`. Check: `npm run build`.
5. Deploy: push to GitHub → import in Vercel → add env vars.
6. **Daily reports**: Vercel Hobby cron runs only once a day, so use the included GitHub Action (`.github/workflows/cron.yml`, hourly). Add repo secrets `APP_URL` (e.g. https://yourapp.vercel.app) and `CRON_SECRET`. Each hour the endpoint finds users whose "yesterday" (in their time zone) has not been reported and emails them; `report_log` (primary key user+date) prevents duplicates. Reports go out shortly after local midnight (GitHub schedules can lag a few minutes).

## How it meets the key requirements
- **Accurate timer**: running state is stored as an absolute `ends_at` timestamp in the database; remaining time = `ends_at − now`. The interval only repaints. Phone lock, refresh, and other devices all recover the right time. Only completed/partial focus sessions are saved; breaks are never recorded.
- **Privacy**: Row Level Security on every table (`user_id = auth.uid()`); `report_log` has no client access.
- **Focus mode**: Fullscreen API + Screen Wake Lock where supported. iPhone Safari does not allow Fullscreen on web pages, so it falls back to a full-viewport overlay (use Share → Add to Home Screen for a chrome-less view). Wake Lock needs iOS 16.4+.
- Keyboard: Space = start/pause, F = focus mode.

## Limitations
- Not run or tested here (no build or live Supabase check was done); run `npm run build` first.
- No PWA manifest/offline support; no sound file (uses a short beep); email is plain text; minimal tests.
- Pause/resume doesn't create a new session record; a session is stored when it completes or is reset (partial).
