-- Stock Lab daily grading (optional). Run once AFTER the stocklab function is deployed.
-- Grades every day at 5 pm India time, only for accounts that turned it on in Stock Lab's settings.
-- Replace the two values in CAPITALS first:
--   YOUR-PROJECT-REF   the part before .supabase.co in your project URL
--   YOUR-CRON-SECRET   the CRON_SECRET you saved in Edge Function secrets (the same one My Desk's reminders use)

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('stocklab-daily') where exists (select 1 from cron.job where jobname = 'stocklab-daily');

select cron.schedule(
  'stocklab-daily',
  '30 11 * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/stocklab',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object('action', 'daily', 'secret', 'YOUR-CRON-SECRET'),
    timeout_milliseconds := 150000
  );
  $$
);
