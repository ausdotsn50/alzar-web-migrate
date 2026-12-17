import type { SupabaseClient } from '@supabase/supabase-js'
import { kindsOf, type ChangeLine, type ChangeLogReader } from '../data/changeLog'
import { RestoreRefused, type DeletedItem } from '../data/deleted'
import type { Server } from '../data/server'

const COLUMNS = 'id, changed_at, staff_name, record_kind, record_name, action, field, old_value, new_value, orders_count, business_day, customer_name, is_utang, delivery_counts_count, utangs_count, utang_payments_count, write_offs_count'

/**
 * Reads the Change log from Supabase: newest phone time first, and the newest line first among lines with the same
 * time. The next page starts after the last line shown, so lines that arrive in between do not repeat a line.
 */
export function readChangeLogWith(client: SupabaseClient): ChangeLogReader {
  return async ({ kind, after, limit }) => {
    let query = client.from('change_log').select(COLUMNS).order('changed_at', { ascending: false }).order('id', { ascending: false }).limit(limit)
    const kinds = kindsOf(kind)
    if (kinds) query = query.in('record_kind', kinds)
    if (after) query = query.or(`changed_at.lt."${after.changed_at}",and(changed_at.eq."${after.changed_at}",id.lt.${after.id})`)
    const { data, error } = await query
    if (error) throw error
    return data as ChangeLine[]
  }
}

/**
 * The deleted items of the last 30 days, newest Delete first, with the entries of the Log book (#102). The live version
 * asks with no argument and gets only the kinds it knows.
 */
export function readDeletedWith(client: SupabaseClient): Server['readDeleted'] {
  return async () => {
    const { data, error } = await client.rpc('deleted_items', { with_entries: true })
    if (error) throw error
    return data as DeletedItem[]
  }
}

/** A Restore through the server function. A refusal (check_violation) carries the server's reason. */
export function restoreWith(client: SupabaseClient): Server['restore'] {
  return async ({ kind, id }) => {
    const { data, error } = await client.rpc('restore_deleted', { kind, item_id: id })
    if (error?.code === '23514') throw new RestoreRefused(error.message)
    if (error) throw error
    return data as number
  }
}

export function serverWith(client: SupabaseClient): Server {
  return { readChangeLog: readChangeLogWith(client), readDeleted: readDeletedWith(client), restore: restoreWith(client) }
}
