import type { SignIn as SignInFn } from '../backend/auth'
import type { StaffSession } from '../backend/session'
import { GettingData } from './GettingData'
import { Moved } from './Moved'
import { SignIn } from './SignIn'
import { Tabs } from './Tabs'
import { UpdateNeededGate } from './Updates'

export type ShellState = {
  /** The signed-in Staff member, kept on the phone, so it holds offline too. */
  session: StaffSession | null
  online: boolean
  sync: {
    hasSynced: boolean
    downloadedFraction: number | null
    /** The phone has a network but cannot reach the sync service, for example on Wi-Fi with no internet. */
    cannotReachServer: boolean
  }
  /** The new address, in the last version at an old one (VITE_MOVED_TO). Then the app shows only "Alzar has moved". */
  movedTo?: string
}

/**
 * Picks the first screen that applies, in the spec's order. "Install Alzar" comes before it, in InstallGate. "Update
 * needed" reads the minimum version from the local copy, so it comes after the first download.
 */
export function Shell({ state, signIn }: { state: ShellState; signIn: SignInFn }) {
  const connected = state.online && !state.sync.cannotReachServer
  // PREVIEW ONLY, never merge: sign in first, so the preview shows the Sign out button.
  if (state.movedTo && state.session && state.sync.hasSynced) return <Moved movedTo={state.movedTo} signedIn={state.session ? { staffId: state.session.staffId, online: connected } : undefined} />
  if (!state.session) return <SignIn online={state.online} signIn={signIn} />
  if (!state.sync.hasSynced) return <GettingData connected={connected} downloadedFraction={state.sync.downloadedFraction} />
  return (
    <UpdateNeededGate>
      <Tabs staffId={state.session.staffId} online={connected} />
    </UpdateNeededGate>
  )
}
