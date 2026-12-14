-- PowerSync's replication slots. After you redeploy PowerSync, the old slot stays and keeps old changes, which can
-- fill the 500 MB disk. Run it in the Supabase SQL editor.

-- 1. List the slots. The new one is active. An old one is not active.
select slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) as held
from pg_replication_slots;

-- 2. Remove the old one. Paste its slot_name. Never remove the active one.
select pg_drop_replication_slot('old_slot_name');
