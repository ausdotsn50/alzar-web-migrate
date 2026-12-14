import { useState } from 'react'
import { useStaffName } from '../data/station'
import { NumberedSteps } from '../ui/NumberedSteps'
import { FullScreen, ScreenTitle } from '../ui/Screen'
import { SignOutSheet } from './AccountSheets'

/** A signed-in Staff member on the "Alzar has moved" screen, and whether the phone can reach the server. */
type SignedIn = { staffId: string; online: boolean }

/** The address without "https://" or a last "/", as people type it: "alzar.web.app". */
const typedAddress = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/**
 * "Alzar has moved" (ticket #13): the last version at an old address, built with VITE_MOVED_TO. Nobody can log new
 * Orders in it. A signed-in Staff member signs out, which waits until every change on the phone syncs. Then the
 * Staff member installs Alzar from the new address.
 */
export function Moved({ movedTo, signedIn }: { movedTo: string; signedIn?: SignedIn }) {
  const [signingOut, setSigningOut] = useState(false)
  const steps = [
    ...(signedIn ? ['Tap Sign out. It waits until every change on this phone syncs.'] : []),
    'Open the new address in Safari on an iPhone, or in Chrome on Android.',
    'Install Alzar from there, and sign in.',
    'Delete the old Alzar icon.',
  ]
  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <ScreenTitle>Alzar has moved</ScreenTitle>
        <div className="flex flex-col gap-4">
          <p>Alzar has a new address. Nobody can log Orders here any more.</p>
          <a href={movedTo} className="rounded-xl bg-white p-4 text-center font-semibold break-all text-brand-dark underline">
            {typedAddress(movedTo)}
          </a>
        </div>
        <NumberedSteps steps={steps} />
        {signedIn && (
          <button type="button" onClick={() => setSigningOut(true)} className="min-h-14 w-full rounded-xl bg-brand px-4 text-lg font-bold text-white active:bg-brand-dark">
            Sign out
          </button>
        )}
      </div>
      {signedIn && signingOut && <MovedSignOut {...signedIn} onClose={() => setSigningOut(false)} />}
    </FullScreen>
  )
}

/** Its own component, so the name hook runs only when a Staff member is signed in. */
function MovedSignOut({ staffId, online, onClose }: SignedIn & { onClose: () => void }) {
  return <SignOutSheet name={useStaffName(staffId)} online={online} onClose={onClose} />
}
