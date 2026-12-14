import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChangeLine, ChangeLogReader } from '../data/changeLog'

const COLUMNS = 'id, changed_at, staff_name, record_kind, record_name, action, field, old_value, new_value, orders_count'

/**
 * Reads the Change log from Supabase: newest phone time first, and the newest line first among lines with the same
 * time. The next page starts after the last line shown, so lines that arrive in between do not repeat a line.
 */
export function readChangeLogWith(client: SupabaseClient): ChangeLogReader {
  return async ({ kind, after, limit }) => {
    let query = client.from('change_log').select(COLUMNS).order('changed_at', { ascending: false }).order('id', { ascending: false }).limit(limit)
    if (kind !== 'all') query = query.eq('record_kind', kind)
    if (after) query = query.or(`changed_at.lt."${after.changed_at}",and(changed_at.eq."${after.changed_at}",id.lt.${after.id})`)
    const { data, error } = await query
    if (error) throw error
    return data as ChangeLine[]
  }
}
