import { useState, type FormEvent } from 'react'
import type { SignIn as SignInFn } from '../backend/auth'
import { Logo } from '../ui/Icon'
import { FullScreen, Notice } from '../ui/Screen'

export function SignIn({ online, signIn }: { online: boolean; signIn: SignInFn }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setProblem(null)
    const result = await signIn(email, password)
    // On success the shell moves on, so this screen goes away.
    setProblem(result)
    setBusy(false)
  }

  const fieldClass = 'mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand-line'

  return (
    <FullScreen>
      <div className="flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <Logo />
          <h1 className="text-xl font-bold text-brand-dark">Sign in to Alzar</h1>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="block font-semibold">
            Email
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
          </label>
          <label className="block font-semibold">
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass} />
          </label>

          {!online && <Notice tone="warning">Sign-in needs internet</Notice>}
          {online && problem && <Notice tone="problem">{problem}</Notice>}

          <button
            type="submit"
            disabled={!online || busy}
            className="mt-2 min-h-12 rounded-xl bg-brand px-4 font-semibold text-white disabled:bg-slate-300 disabled:text-slate-600"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="text-slate-600">Forgot your password? Ask the owner.</p>
      </div>
    </FullScreen>
  )
}
