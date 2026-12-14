import { useState } from 'react'
import { useStaffName } from '../data/station'
import { FullScreen, ScreenTitle } from '../ui/Screen'
import { SignOutSheet } from './AccountSheets'

/** The address to show for a link: "alzar.web.app" for "https://alzar.web.app/". */
const shown = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

/**
 * "Alzar has moved" (ticket #13): the last version at an old address, built with VITE_MOVED_TO. It lets nobody log
 * new orders. A signed-in Staff member signs out, which waits until every change has synced, then installs Alzar from
 * the new address.
 */
export function Moved({ movedTo, staffId, online }: { movedTo: string; staffId?: string; online?: boolean }) {
  const [signingOut, setSigningOut] = useState(false)
  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <ScreenTitle>Alzar has moved</ScreenTitle>
        <div className="flex flex-col gap-4">
          <p>Alzar has a new address. Orders cannot be logged here any more.</p>
          <a href={movedTo} className="rounded-xl bg-white p-4 text-center font-semibold break-all text-brand-dark underline">
            {shown(movedTo)}
          </a>
        </div>
        <ol className="flex list-decimal flex-col gap-2 pl-6">
          {staffId && <li>Tap Sign out. It waits until every change on this phone has synced.</li>}
          <li>Open the new address in Safari on an iPhone, or in Chrome on Android, and install Alzar.</li>
          <li>Sign in, then delete the old Alzar icon.</li>
        </ol>
        {staffId && (
          <button type="button" onClick={() => setSigningOut(true)} className="min-h-14 w-full rounded-xl bg-brand px-4 text-lg font-bold text-white active:bg-brand-dark">
            Sign out
          </button>
        )}
      </div>
      {staffId && signingOut && <MovedSignOut staffId={staffId} online={online ?? false} onClose={() => setSigningOut(false)} />}
    </FullScreen>
  )
}

function MovedSignOut({ staffId, online, onClose }: { staffId: string; online: boolean; onClose: () => void }) {
  return <SignOutSheet name={useStaffName(staffId)} online={online} onClose={onClose} />
}
