import { GettingData } from './GettingData'
import { SignIn } from './SignIn'
import { Tabs } from './Tabs'

export type ShellState = {
  /** The signed-in Staff member, kept on the phone, so it holds offline too. */
  session: { staffId: string } | null
  online: boolean
  sync: { hasSynced: boolean; downloadedFraction: number | null }
}

/**
 * Picks the first screen that applies, in the spec's order.
 * Later tickets add "Install Alzar" (#37), "Alzar has moved", and "Update needed" (#39).
 */
export function Shell({ state, signIn }: { state: ShellState; signIn: (email: string, password: string) => Promise<string | null> }) {
  if (!state.session) return <SignIn online={state.online} signIn={signIn} />
  if (!state.sync.hasSynced) return <GettingData online={state.online} downloadedFraction={state.sync.downloadedFraction} />
  return <Tabs staffId={state.session.staffId} />
}
