// The one module through which screens read the phone's local copy of the Station's data.
import { useQuery } from '@powersync/react'

export type ProductTile = { id: string; name: string; base_price_centavos: number }

/** Products that are not deleted, A to Z. A Product deleted on this phone leaves at once, before it syncs. */
export function useProducts(): ProductTile[] {
  const { data } = useQuery<ProductTile>(
    'SELECT id, name, base_price_centavos FROM products WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE',
  )
  return data
}

/** The Staff member's name for the screens, or null until it has synced. */
export function useStaffName(staffId: string): string | null {
  const { data } = useQuery<{ name: string }>('SELECT name FROM staff WHERE id = ?', [staffId])
  return data[0]?.name ?? null
}
