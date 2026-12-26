# Turning on Stock Lab

Stock Lab opens from My Desk's menu and uses the same sign-in. It needs two things added to your Supabase project, once. About 5 minutes, on a laptop.

If you already set up Stock Lab in this same Supabase project, skip to step 3: your tables and function will be used as they are.

## Step 1. Create the tables

1. Open `supabase/stocklab/1-tables.sql` in this repository and copy all of it.
2. In Supabase, open **SQL Editor**, start a new query, paste, and press **Run**.

You should see "Success". Stock Lab now opens and saves, but has no prices yet.

## Step 2. Add the price function

1. In Supabase, open **Edge Functions** and choose to deploy a new function **in the editor**.
2. Name it exactly `stocklab`.
3. Delete the sample code, paste all of `supabase/functions/stocklab/index.ts`, and deploy.
4. Open the function's settings and turn **Verify JWT** off. The function checks your sign-in itself.

It needs no keys from you.

## Step 3. Check it

In Stock Lab, open **Playbook & settings**, then **Your data**, and press **Check connection**. Both lines should show a tick, with a price for RELIANCE.

## Step 4. Daily grading (optional)

Without this, calls are graded when you press **Grade all calls now**.

1. The timer uses the same `CRON_SECRET` as My Desk's reminders (SETUP.md, step 9b). If you skipped that, add a secret called `CRON_SECRET` under Edge Functions, Secrets, with any long random text.
2. Open `supabase/stocklab/2-daily-grading.sql`, replace the two values in CAPITALS, and run it in the SQL Editor. Don't save your secret in this repository, because it is public.
3. In Stock Lab, open **Playbook & settings** and turn on **Daily automatic grading**.

## How calls are graded

- Prices are daily, from Yahoo Finance, and can be delayed. Grading starts the day after you save a call.
- Blank entry: bought at the saved price. Entry above the price waits for a breakout, below waits for a pullback, until the "valid for" days run out.
- If the stop and the target are both touched on one day, the stop counts.
- If the price jumps past your stop or target overnight, the opening price is used.
- Results are in R, based on the risk you planned. Profit and loss includes your cost setting.
