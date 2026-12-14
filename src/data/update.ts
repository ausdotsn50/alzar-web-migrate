import { createContext, useContext } from 'react'

/** This build's version, for example "2026.12.13-2". The build sets it. Tests and a bare dev start see "dev". */
export const APP_VERSION: string = import.meta.env.VITE_APP_VERSION ?? 'dev'

/** The app's updates: this version, whether a new one is ready, and the Reload that starts it. */
export type Update = {
  version: string
  /** A new version downloaded and waits for Reload. */
  ready: boolean
  /** Starts the new version: the page reloads. If none waits yet, it looks for one first. */
  reload: () => Promise<void>
}

export const UpdateContext = createContext<Update>({ version: APP_VERSION, ready: false, reload: async () => location.reload() })

export const useUpdate = () => useContext(UpdateContext)

/** "2026.12.13-2" as numbers to compare: the date, then the counter. Anything else, such as "dev" or "0", is null. */
function parts(version: string): number[] | null {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})-(\d+)$/.exec(version.trim())
  return match ? match.slice(1).map(Number) : null
}

/**
 * Whether this version is older than the minimum version in the Station setting. A minimum of "0", the default, blocks
 * nothing, and neither does a version that is not a build of the app, such as "dev": a wrong value must never lock
 * every phone out.
 */
export function isBelowMinimum(version: string, minimum: string | null | undefined): boolean {
  const have = parts(version)
  const need = parts(minimum ?? '')
  if (!have || !need) return false
  for (let i = 0; i < have.length; i++) if (have[i] !== need[i]) return have[i] < need[i]
  return false
}
