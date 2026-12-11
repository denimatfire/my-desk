-- My Desk reminder schedule. Run once AFTER the daily-reminders function is deployed (SETUP step 6).
-- Replace the two values in CAPITALS first:
--   YOUR-PROJECT-REF   the part before .supabase.co in your project URL
--   YOUR-CRON-SECRET   the CRON_SECRET you saved in Edge Function secrets

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('mydesk-reminders') where exists (select 1 from cron.job where jobname = 'mydesk-reminders');

-- Every 15 minutes the function checks whether it is your morning or checklist time
-- (set in the app under Backup & settings) and sends at most one of each per day.
select cron.schedule(
  'mydesk-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/daily-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object('secret', 'YOUR-CRON-SECRET')
  );
  $$
);
