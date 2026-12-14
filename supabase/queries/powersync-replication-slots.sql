-- PowerSync's replication slots. Run it in the Supabase SQL editor.
-- After a redeploy of PowerSync, the old slot stays. It keeps old changes, which can fill the 500 MB disk.

-- 1. List the slots. The new slot is active. An old slot is not active.
select slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) as disk_used
from pg_replication_slots;

-- 2. Never remove the active slot, because PowerSync then stops. Paste the slot_name of the old slot, then run this line.
select pg_drop_replication_slot('old_slot_name');
