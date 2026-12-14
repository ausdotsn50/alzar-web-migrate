import { useEffect, useId, useState } from 'react'
import { MIN_PASSWORD_LETTERS, passwordLength, useAccount } from '../data/account'
import { useWaitingChangesOrLoading } from '../data/station'
import { plural } from '../data/words'
import { fieldClass, SaveButton } from '../ui/Form'
import { Notice } from '../ui/Screen'
import { Sheet } from '../ui/Sheet'

/** The Change password sheet: variant EC (ticket #18). Online only, the new password typed twice, no email. */
export function ChangePasswordSheet({ name, online, onClose, onSaved }: { name: string | null; online: boolean; onClose: () => void; onSaved: () => void }) {
  const { changePassword } = useAccount()
  const [first, setFirst] = useState('')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const short = passwordLength(first) < MIN_PASSWORD_LETTERS
  const differ = again.length > 0 && first !== again
  const ready = online && !short && first === again
  const label = !online ? 'Needs internet' : short ? 'Enter a new password' : first !== again ? 'Type it the same twice' : 'Save new password'

  const save = async () => {
    setSaving(true)
    setProblem(null)
    const answer = await changePassword(first).catch(() => 'The password did not change. Try again.')
    setSaving(false)
    if (answer) setProblem(answer)
    else onSaved()
  }

  return (
    <Sheet
      title="Change password"
      note={name ? `For ${name}, on every phone` : undefined}
      onClose={onClose}
      footer={<SaveButton label={saving ? 'Saving…' : label} disabled={!ready || saving} onClick={save} />}
    >
      <div className="flex flex-col gap-4">
        <PasswordField label="New password" value={first} onChange={setFirst} hint={first.length > 0 && short ? `Use ${MIN_PASSWORD_LETTERS} characters or more.` : undefined} />
        <PasswordField label="New password again" value={again} onChange={setAgain} problem={differ ? 'The two passwords are not the same.' : undefined} />
        {!online && <p className="text-sm text-slate-600">You are offline. Connect to the internet to change your password.</p>}
        {problem && <Notice tone="problem">{problem}</Notice>}
      </div>
    </Sheet>
  )
}

function PasswordField({ label, value, onChange, hint, problem }: { label: string; value: string; onChange: (v: string) => void; hint?: string; problem?: string }) {
  const id = useId()
  const note = hint ?? problem
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-field`} className="text-sm font-semibold text-slate-700">
        {label}
      </label>
      <input
        id={`${id}-field`}
        type="password"
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={note ? id : undefined}
        className={`${fieldClass} h-14 text-lg`}
      />
      {note && (
        <span id={id} className={`text-sm ${problem ? 'text-red-700' : 'text-slate-600'}`}>
          {note}
        </span>
      )}
    </div>
  )
}

/**
 * The Sign out sheet. Sign out waits until the upload queue is empty, so no change is lost and no other Staff member
 * uploads this one's changes. While it waits, it says how many changes still wait.
 */
export function SignOutSheet({ name, online, onClose }: { name: string | null; online: boolean; onClose: () => void }) {
  const { signOut } = useAccount()
  const waiting = useWaitingChangesOrLoading()
  const [asked, setAsked] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!asked || waiting !== 0) return
    signOut().catch(() => {
      setAsked(false)
      setFailed(true)
    })
  }, [asked, waiting, signOut])

  const changes = waiting ? plural(waiting, 'change') : ''
  const label = !asked ? 'Sign out' : waiting ? `Waiting for ${changes} to sync` : 'Signing out…'
  return (
    <Sheet
      title="Sign out?"
      note={name ? `Signed in as ${name}` : undefined}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={asked || waiting === undefined}
          onClick={() => {
            setFailed(false)
            setAsked(true)
          }}
          className="min-h-14 w-full rounded-xl bg-red-700 px-4 text-lg font-bold text-white active:bg-red-800 disabled:bg-slate-200 disabled:text-slate-600"
        >
          {label}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {waiting ? (
          <>
            <p>
              {changes} {waiting === 1 ? 'waits' : 'wait'} on this phone to sync. Sign out waits for {waiting === 1 ? 'it' : 'them'}, so nothing is lost.
            </p>
            {!online && <p className="text-sm text-slate-600">Connect to the internet so {waiting === 1 ? 'it' : 'they'} can sync.</p>}
          </>
        ) : (
          <p>To sign in again on this phone, you need your email and password.</p>
        )}
        {failed && <Notice tone="problem">Sign out did not work. Try again.</Notice>}
      </div>
    </Sheet>
  )
}
