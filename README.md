# Fortnight (working name) — the movie club app

A movie every two weeks. Founders and friends watch it, score it in nine categories, and the club score is revealed once all three founders are in (or the window closes).

**Stack:** Next.js 16 on Vercel · Supabase (login + Postgres) · TMDB (posters and title search) · any SMTP account for email (Gmail works).

---

## How it works

| | |
|---|---|
| **Schedule** | 24 movies a year, starting on the 1st and 16th of every month. Picks rotate Nick → Davis → Ryan. |
| **Scoring** | Nine categories, 0–10 in half points. Weighted score = Story 20% + Acting 15% + Cinematography 10% + Direction 20% + Script 10% + Pacing 5% + Sound 5% + Character 10% + Entertainment 5%, × 10. |
| **Reveal** | Every score for a movie stays hidden until all three founders lock in **or** its window closes (checked nightly just after midnight Toronto time). Founders get an email, and everyone sees a curtain-up reveal the next time they open the app. |
| **Late scores** | After a reveal, anyone who hasn't scored can still add a score once. It's marked "late" and counts toward the averages. |
| **Founders only (for now)** | Only the three founders can sign in. Friend accounts, invite codes and the Public score are built but switched off. Set `FRIENDS_ENABLED = true` in `src/lib/config.ts` to bring them back. |
| **Yearly picks** | Each founder enters 8 picks privately, with TMDB autocomplete. Movies the club has already watched are flagged. Once all three submit, the schedule is created and a slate reveal plays for a week. The admin can edit anything afterwards. |
| **Accounts** | No passwords. You type your email and get a sign-in link (or a 6-digit code, once custom SMTP is set up). Logged-out visitors see only the Home page: the current movie and past ratings. |

---

## Setup (about 30 minutes, all free)

### 1. TMDB (movie data)
1. Create an account at [themoviedb.org](https://www.themoviedb.org/signup).
2. Go to **Settings → API**, request an API key, and choose **Personal / non-commercial**.
3. Copy the **API Read Access Token** (the long one). That's `TMDB_READ_TOKEN`.

### 2. An email account for sending (optional to start)
Supabase's built-in email only reaches members of your Supabase team, so the app needs its own sender. The easiest free option with no domain is a Gmail account:
1. Create a Gmail account for the club (or use one of yours).
2. Turn on **2-Step Verification**, then create an **App Password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Use `smtp.gmail.com`, port `465`, the Gmail address, and the app password.

Once you have a domain you can switch to a provider like Resend or Brevo by changing the SMTP settings. No code changes are needed.

### 3. Supabase (database and login)
1. Create a project at [supabase.com](https://supabase.com). Pick the region closest to Toronto (e.g. `us-east-1` or `ca-central-1`).
2. **SQL Editor → New query**: paste all of `supabase/migrations/0001_init.sql`, then run it.
3. Open `supabase/seed.sql` and **replace the three example emails** near the top with your real ones, all lowercase. Paste the file into a new query and run it. This loads all 48 movies and every historical score.
4. **Authentication → URL Configuration**: set **Site URL** to your Vercel address, and add `https://YOUR-SITE.vercel.app/auth/callback` under **Redirect URLs**. Add `http://localhost:3000/auth/callback` too if you'll run it locally.
5. **Sign-in emails.** There are two options:
   - **No email account yet (fine to start):** Supabase's built-in sender only emails members of your Supabase team, so invite the other founders under **Organization settings → Team**. It sends a sign-in *link*; open it on the same device and browser you requested it from. It's limited to about 2 emails an hour.
   - **With your own sender (later):** under **Authentication → Emails → SMTP Settings**, enter the Gmail details from step 2. Then, in the **Magic Link** and **Confirm signup** templates, add `<p style="font-size:32px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>` so the email also shows a 6-digit code. Codes work in the home-screen app; links open in Safari instead.
6. **Project Settings → API**: copy the Project URL, the `anon` / publishable key and the `service_role` / secret key.

### 4. Vercel (hosting)
1. At [vercel.com/new](https://vercel.com/new), import this GitHub repo.
2. Add every variable from `.env.example` with your values. Set `NEXT_PUBLIC_SITE_URL` to the address Vercel gives you, and `CRON_SECRET` to any long random string.
3. Deploy. The nightly reveal job in `vercel.json` is picked up automatically.

### 5. First run
1. Open the site, tap **Sign in**, and enter your founder email. Tap the link in the email (or enter the code, if you set up custom SMTP).
2. Go to **Admin → Fetch from TMDB** to pull posters for all 48 movies.
3. On your phone: **Share → Add to Home Screen**.

---

## Local development
```bash
cp .env.example .env.local   # fill it in
npm install
npm run dev
```

## Changing things later
- **Club name:** set `NEXT_PUBLIC_CLUB_NAME` in Vercel and redeploy.
- **Historical data:** edit `scripts/data/*.tsv`, then run `python3 scripts/build_seed.py` to regenerate `supabase/seed.sql` (for a fresh database). Negative category scores are clamped to 0.
- **Push notifications:** not built yet. Planned for a later phase.

Movie data and images are provided by [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
