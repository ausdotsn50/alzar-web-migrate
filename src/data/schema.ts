import { column, Schema, Table } from '@powersync/common'

// The phone's local SQLite copy. PowerSync adds the `id` column (a UUID as text) to every table.
// Times are text in ISO 8601. Money is a whole number of centavos.

const staff = new Table({
  name: column.text,
})

const products = new Table({
  name: column.text,
  base_price_centavos: column.integer,
  created_by: column.text,
  created_at: column.text,
  last_changed_by: column.text,
  last_changed_at: column.text,
  deleted_by: column.text,
  deleted_at: column.text,
})

export const AppSchema = new Schema({ staff, products })

export type Database = (typeof AppSchema)['types']
