-- Make sure that the nightly Wipe runs. Run it in the Supabase SQL editor.
-- The Wipe removes items deleted more than 30 days ago, at 3:30 AM Philippine time.
-- A Wipe that runs shows the job, and its last runs show "succeeded".
select jobname, schedule, active from cron.job where jobname = 'wipe';

select start_time at time zone 'Asia/Manila' as started, status, return_message
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'wipe')
order by start_time desc
limit 5;

-- If the first query shows no job, for example in a new project after a Rebuild from backup, do these steps:
-- 1. Turn on pg_cron in Database, then Extensions.
-- 2. Remove the two dashes at the start of the next line. Select only that line, and run it once.
-- select cron.schedule('wipe', '30 19 * * *', 'select public.wipe(now())');
