-- Run once on the public demo, and never on a project with real customers: every
-- night at 4:00 in São Paulo (7:00 UTC) the demo businesses go back to their
-- first state and every booking made there is deleted.
create extension if not exists pg_cron;

select cron.schedule('reset-demo', '0 7 * * *', 'select private.reset_demo()');

-- To stop it: select cron.unschedule('reset-demo');
-- To see the last runs: select * from cron.job_run_details order by start_time desc limit 5;
