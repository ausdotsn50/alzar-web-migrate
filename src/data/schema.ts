import { column, Schema, Table } from '@powersync/common'

// The phone's local SQLite copy. PowerSync adds the `id` column (a UUID as text) to every table.
// Times are text in ISO 8601. Money is a whole number of centavos.

const staff = new Table({
  name: column.text,
})

// Each "<field>_changed_at" column is the phone time of that field's last change. The later one wins on the server (#26).

const products = new Table({
  name: column.text,
  name_changed_at: column.text,
  base_price_centavos: column.integer,
  base_price_centavos_changed_at: column.text,
  created_by: column.text,
  created_at: column.text,
  last_changed_by: column.text,
  last_changed_at: column.text,
  deleted_by: column.text,
  deleted_at: column.text,
})

const customers = new Table({
  name: column.text,
  name_changed_at: column.text,
  address: column.text,
  address_changed_at: column.text,
  created_by: column.text,
  created_at: column.text,
  last_changed_by: column.text,
  last_changed_at: column.text,
  deleted_by: column.text,
  deleted_at: column.text,
})

/** One row, id 'station': the settings every phone shares. */
const station_settings = new Table({
  delivery_fee_centavos: column.integer,
  delivery_fee_centavos_changed_at: column.text,
  last_changed_by: column.text,
  last_changed_at: column.text,
  /** The oldest app version that may run (#39). */
  minimum_version: column.text,
})

const orders = new Table(
  {
    product_id: column.text,
    customer_id: column.text,
    /** 'walk-in' or 'delivery'. */
    type: column.text,
    quantity: column.integer,
    unit_price_centavos: column.integer,
    delivery_fee_centavos: column.integer,
    total_centavos: column.integer,
    /** 1 if the Customer did not pay at the time (#99). A walk-in Utang needs a Customer. Empty or 0 is paid. */
    is_utang: column.integer,
    logged_by: column.text,
    logged_at: column.text,
    deleted_by: column.text,
    deleted_at: column.text,
    deleted_with: column.text,
  },
  { indexes: { logged_at: ['logged_at'] } },
)

/** Money the Station spent (#31). It never changes after staff log it, except its Delete. */
const expenses = new Table(
  {
    title: column.text,
    amount_centavos: column.integer,
    /**
     * The Business day it counts on, as "2026-12-14" (#97). An Expense that the old version logged on this phone has
     * none until the server sets it and it syncs back.
     */
    business_day: column.text,
    logged_by: column.text,
    logged_at: column.text,
    deleted_by: column.text,
    deleted_at: column.text,
  },
  { indexes: { logged_at: ['logged_at'], business_day: ['business_day'] } },
)

/**
 * The units of one Product that employees delivered on one Business day, as the paper shows them (#98). It saves the
 * prices in use when staff log it. It never changes after staff log it, except its Delete.
 */
const delivery_counts = new Table(
  {
    /** The Business day it counts on, as "2026-12-14". */
    business_day: column.text,
    product_id: column.text,
    units: column.integer,
    unit_price_centavos: column.integer,
    delivery_fee_centavos: column.integer,
    total_centavos: column.integer,
    logged_by: column.text,
    logged_at: column.text,
    deleted_by: column.text,
    deleted_at: column.text,
    deleted_with: column.text,
  },
  { indexes: { business_day: ['business_day'] } },
)

/**
 * A delivery Utang (#100): units of one Product delivered to a Customer on one Business day that the Customer did not
 * pay for. It adds to the Balance and nothing to Revenue, because its units are already in the Delivery count. It saves
 * the prices in use when staff log it. It never changes after staff log it, except its Delete.
 */
const utangs = new Table(
  {
    /** The Business day it belongs to, as "2026-12-14". */
    business_day: column.text,
    customer_id: column.text,
    product_id: column.text,
    units: column.integer,
    unit_price_centavos: column.integer,
    delivery_fee_centavos: column.integer,
    total_centavos: column.integer,
    logged_by: column.text,
    logged_at: column.text,
    deleted_by: column.text,
    deleted_at: column.text,
    deleted_with: column.text,
  },
  { indexes: { business_day: ['business_day'], customer_id: ['customer_id'] } },
)

/** The columns of an Utang payment and of a Write-off, which are the same. */
const utangMoney = {
  /** The Business day it belongs to, as "2026-12-14". */
  business_day: column.text,
  customer_id: column.text,
  amount_centavos: column.integer,
  logged_by: column.text,
  logged_at: column.text,
  deleted_by: column.text,
  deleted_at: column.text,
  deleted_with: column.text,
}

/**
 * An Utang payment (#101): money that a Customer paid against their Balance, under one Business day. It lowers the
 * Balance and stays out of Revenue. It never changes after staff log it, except its Delete.
 */
const utang_payments = new Table({ ...utangMoney }, { indexes: { business_day: ['business_day'], customer_id: ['customer_id'] } })

/**
 * A Write-off (#101): the whole Balance of a Customer who will not pay, as the phone showed it, under the day when staff
 * wrote it off. Revenue and Net income stay the same. It never changes after staff log it, except its Delete.
 */
const write_offs = new Table({ ...utangMoney }, { indexes: { business_day: ['business_day'], customer_id: ['customer_id'] } })

/**
 * A Staff member's messages about an entry they logged offline that joined a Delete when it arrived (#30, #103). The
 * server writes them, and they sync only to that Staff member until they tap OK. The id is the entry's id.
 */
const order_notices = new Table({
  staff_id: column.text,
  headline: column.text,
  total_centavos: column.integer,
  logged_at: column.text,
  /** 'product' or 'customer'. */
  item_kind: column.text,
  item_name: column.text,
  dismissed_at: column.text,
  /** 'order', 'delivery_count', 'utang', 'utang_payment', or 'write_off' (#103). An older message has 'order'. */
  entry_kind: column.text,
})

export const AppSchema = new Schema({ staff, products, customers, station_settings, orders, expenses, delivery_counts, utangs, utang_payments, write_offs, order_notices })
