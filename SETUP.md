# Setting up My Desk 2.0

This turns My Desk into your own app: your own web address, your own private database, an icon on your iPhone and iPad, and real notifications. Everything here is free.

**Time:** about 45 minutes on a laptop, plus 15 minutes for notifications.
**You need:** your GitHub account (you already have the repo), an email address, and your iPhone.

Do the steps in order. Each one says what you should see when it worked.

---

## Step 1. Back up your current data

1. Open your current My Desk (the Claude link).
2. Go to **Backup & settings** and tap **Download backup**.
3. Keep the file (named like `mydesk-backup-2026-12-09-v1.42.json`) somewhere you can find it on your laptop.
4. Make sure you remember your **Secure notes vault password**. You need the same one in the new app.

---

## Step 2. Create your Supabase project (your database)

1. Go to **supabase.com** and sign up (signing in with GitHub is easiest).
2. Click **New project**.
   - **Name:** `my-desk`
   - **Database password:** click **Generate a password** and save it in your password manager. You will rarely need it.
   - **Region:** pick the one closest to you, for example **Mumbai (South Asia)**.
3. Click **Create new project** and wait 1 to 2 minutes until it says the project is ready.

---

## Step 3. Create the tables

1. In the left sidebar click **SQL Editor**, then **New query**.
2. Open the file `supabase/schema.sql` from this folder, copy everything, and paste it in.
3. Click **Run**.

**You should see:** "Success. No rows returned."

---

## Step 4. Copy your two connection values

1. In the sidebar go to **Project Settings** (gear icon), then **API Keys**.
2. Copy the **Publishable key** (starts with `sb_publishable_`). On older projects this is the **anon public** key under "Legacy API keys"; either works.
3. Go to **Project Settings**, then **Data API** (or **API**) and copy the **Project URL** (like `https://abcdefgh.supabase.co`).

Never copy the **secret** or **service_role** key into the app. It is not needed.

---

## Step 5. Put the app on GitHub Pages

1. Open `config.js` in this folder and fill in the two values from Step 4:
   ```js
   supabaseUrl: 'https://abcdefgh.supabase.co',
   supabaseKey: 'sb_publishable_xxxxxxxx',
   ```
2. Copy all files from this folder into your repo and push them. The easiest way is to open Claude Code in your repo folder and say:
   > Replace the contents of this repo with the files from my-desk-repo-v2.0.zip, keep .gitignore, commit as "Release v2.0", tag v2.0 and push to main.
3. On github.com open your repo, go to **Settings**, then **Pages**.
   - **Source:** Deploy from a branch
   - **Branch:** `main`, folder `/ (root)`, then **Save**.
4. Wait 1 to 2 minutes. The page shows your address, like `https://yourname.github.io/my-desk/`. Copy it.

GitHub Pages on a free account needs the repo to be **public**. That is fine: the repo contains only the app, never your data. If you prefer it private, you need a paid GitHub plan, or use Netlify or Cloudflare Pages instead (both free and work the same way).

---

## Step 6. Tell Supabase your address

1. In Supabase go to **Authentication**, then **URL Configuration**.
2. **Site URL:** paste your GitHub Pages address from Step 5.
3. Under **Redirect URLs** click **Add URL** and paste the same address.
4. Save.

This makes the email confirmation and password reset links open your app.

---

## Step 7. Create your account and restore your data

1. On your laptop open your GitHub Pages address.
2. You see the **Sign in** screen. Tap **First time? Create account**, enter your email and a strong password.
3. Check your email and click the confirmation link. It opens My Desk. Sign in.
4. Go to **Backup & settings**, tap **Restore from file**, choose the backup from Step 1, then **Restore**.
5. Open **Secure notes** and unlock with your usual vault password.

**You should see:** all your tasks, cards, premiums, goals, investments and the rest, exactly as before.

6. Lock the door behind you: in Supabase go to **Authentication**, then **Sign In / Providers**, and turn off **Allow new users to sign up**. Your account keeps working; nobody else can create one.

From now on, use only the new app. The Claude link still works, but changes there no longer reach the new app.

---

## Step 8. Install on your iPhone and iPad

1. Open your GitHub Pages address in **Safari**.
2. Tap **Share** (square with an arrow), then **Add to Home Screen**, then **Add**.
3. Open **My Desk** from the new icon and sign in once.

Do the same on your iPad. On your laptops, in Chrome or Edge you can click the install icon in the address bar to get a desktop app.

---

## Step 9. Phone notifications (optional, about 15 minutes)

You get a **morning summary** (card bills, premiums, tasks and maturities due) and an **evening nudge** for unticked checklist items. You choose both times in the app.

### 9a. Create your keys (on your laptop)

1. In the app on your laptop, go to **Backup & settings**, find **Phone notifications** and tap **Create notification keys**.
2. Keep that window open. It shows three values: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`.

### 9b. Save them in Supabase

1. In Supabase go to **Edge Functions**, then **Secrets**.
2. Add these four (Name, Value), then **Save**:
   - `VAPID_PUBLIC_KEY`: from 9a
   - `VAPID_PRIVATE_KEY`: from 9a
   - `CRON_SECRET`: from 9a
   - `VAPID_SUBJECT`: `mailto:` followed by your email, for example `mailto:me@gmail.com`

### 9c. Add the reminder function

1. Go to **Edge Functions**, click **Deploy a new function**, then **Via Editor**.
2. Name it exactly `daily-reminders`.
3. Delete the sample code, then paste everything from `supabase/functions/daily-reminders/index.ts`.
4. Click **Deploy function** and wait about 30 seconds.
5. Open the function's settings and turn **off** **Verify JWT** (it may be called "Enforce JWT verification"). The function checks every caller itself.

### 9d. Add the public key to the app

1. In `config.js` set `vapidPublicKey: '...'` to the `VAPID_PUBLIC_KEY` from 9a.
2. Push the change (ask Claude Code: "commit config.js as Enable notifications and push").

### 9e. Turn on the schedule

1. Open `supabase/schedule.sql`. Replace `YOUR-PROJECT-REF` (the part before `.supabase.co` in your Project URL) and `YOUR-CRON-SECRET` (from 9a).
2. In Supabase **SQL Editor**, paste it and **Run**.

### 9f. Switch it on for each phone

1. Open **My Desk from the Home Screen icon** (notifications only work in the installed app on iPhone, iOS 16.4 or later).
2. Go to **Backup & settings**, tap **Turn on notifications**, then **Allow**.
3. Tap **Send a test**. A notification arrives within a few seconds.

Set **Morning summary at** and **Checklist nudge at** on the same screen. Messages arrive within 15 minutes of those times, at most once a day each.

---

## Updating the app later

When I give you a new version, ask Claude Code:
> Replace index.html with the new one, update CHANGELOG.md, change the CACHE line in sw.js to the new version number, commit as "Release vX.Y", tag it and push.

Devices pick up the update the next time the app is opened while online.

---

## If something goes wrong

- **Stuck on the Sign in screen with "Invalid login credentials":** check the email and password, or use **Forgot password?**
- **The confirmation or reset link opens a blank page or the wrong site:** recheck Step 6.
- **"Not signed in" or nothing syncs:** recheck the two values in `config.js` (Step 4 and 5).
- **No "Turn on notifications" button on iPhone:** open the app from the Home Screen icon, not Safari.
- **"Test failed":** recheck 9b and 9c, especially that Verify JWT is off.
- **No morning message:** it only comes when something is due. Use **Send a test** to check the connection.
- **Supabase says the project is paused:** free projects pause after about a week with no use. Click **Restore** in Supabase; your data is kept.

Your data lives only in your Supabase project and on your own devices. Download a full backup from **Backup & settings** now and then, as before.
