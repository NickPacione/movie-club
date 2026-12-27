# The Movie Club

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
| **Yearly picks** | The My Picks tab: search by title or filter by genre, length, decade, director and main actor, then tap + to add to that year. Two years are open at once (the next one and the one after). Past years are read-only. Picks are private until all three founders lock in; then the schedule is created and the slate reveal plays. The admin can edit anything afterwards. |
| **Accounts** | Founders sign in with an email and password the admin creates in Supabase. Logged-out visitors see only the Home page: the current movie and past ratings. |

---

## Setup (about 30 minutes, all free)

### 1. TMDB (movie data)
1. Create an account at [themoviedb.org](https://www.themoviedb.org/signup).
2. Go to **Settings → API**, request an API key, and choose **Personal / non-commercial**.
3. Copy the **API Read Access Token** (the long one). That's `TMDB_READ_TOKEN`.

### 2. An email account for sending (optional: only needed for "the score is in" emails)
Supabase's built-in email only reaches members of your Supabase team, so the app needs its own sender. The easiest free option with no domain is a Gmail account:
1. Create a Gmail account for the club (or use one of yours).
2. Turn on **2-Step Verification**, then create an **App Password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Use `smtp.gmail.com`, port `465`, the Gmail address, and the app password.

Once you have a domain you can switch to a provider like Resend or Brevo by changing the SMTP settings. No code changes are needed.

### 3. Supabase (database and login)
1. Create a project at [supabase.com](https://supabase.com). Pick the region closest to Toronto (e.g. `us-east-1` or `ca-central-1`).
2. **SQL Editor → New query**: run each file in `supabase/migrations/` in order (`0001_init.sql`, `0002_accent_color.sql`, `0003_push.sql`).
3. Open `supabase/seed.sql` and **replace the three example emails** near the top with your real ones, all lowercase. Paste the file into a new query and run it. This loads all 48 movies and every historical score.
4. **Create the founders' logins** under **Authentication → Users → Add user → Create new user**: for each founder, use the same lowercase email as in `members`, choose a password, and tick **Auto Confirm User**. No emails are sent. Everyone can change their password later on their account page.
5. **Turn off public sign-ups** under **Authentication → Sign In / Providers**: switch off **Allow new users to sign up**, but keep the Email provider enabled.
6. **Project Settings → API**: copy the Project URL, the `anon` / publishable key and the `service_role` / secret key.

### 4. Vercel (hosting)
1. At [vercel.com/new](https://vercel.com/new), import this GitHub repo.
2. Add every variable from `.env.example` with your values. Set `NEXT_PUBLIC_SITE_URL` to the address Vercel gives you, and `CRON_SECRET` to any long random string.
3. Deploy. The nightly reveal job in `vercel.json` is picked up automatically.

### 5. First run
1. Open the site, tap **Sign in**, and use the email and password you created in Supabase.
2. Go to **Admin → Fetch from TMDB** to pull posters for all 48 movies. This also picks each movie's colour from its poster.
3. On your phone: **Share → Add to Home Screen**.

---

## Forgotten passwords
- **A founder forgot theirs:** Admin → Passwords → choose them and set a new one.
- **The admin forgot theirs:** in Supabase's SQL Editor, run
  ```sql
  update auth.users set encrypted_password = crypt('a-new-password', gen_salt('bf')) where email = 'you@example.com';
  ```
  Then sign in and change it on your account page. A password manager (iCloud Keychain, Google, 1Password) saves you from this.

## Local development
```bash
cp .env.example .env.local   # fill it in
npm install
npm run dev
```

## Changing things later
- **Club name:** set `NEXT_PUBLIC_CLUB_NAME` in Vercel and redeploy.
- **Historical data:** edit `scripts/data/*.tsv`, then run `python3 scripts/build_seed.py` to regenerate `supabase/seed.sql` (for a fresh database). Negative category scores are clamped to 0.
- **Push notifications:** for anyone who adds the app to their home screen and turns them on (Account page, or the prompt on Home). Sent when someone marks a movie watched or locks in a score during its window (not for catch-up on past movies), when a new window starts (daily job, ~9am Toronto), and when a reveal is ready. The app makes its own push keys and stores them in `app_settings`.

Movie data and images are provided by [TMDB](https://www.themoviedb.org). This product uses the TMDB API but is not endorsed or certified by TMDB.
