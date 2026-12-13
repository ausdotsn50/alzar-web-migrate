import { useState, type FormEvent } from 'react'
import { Logo } from '../ui/Icon'

export function SignIn({ online, signIn }: { online: boolean; signIn: (email: string, password: string) => Promise<string | null> }) {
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

  const field = 'mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand-line'

  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col bg-slate-100">
      <main className="px-safe mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 py-8">
        <div className="flex items-center gap-3">
          <Logo />
          <h1 className="text-xl font-bold text-brand-dark">Sign in to Alzar</h1>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="block font-semibold">
            Email
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <label className="block font-semibold">
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
          </label>

          {!online && (
            <p role="status" className="rounded-xl bg-amber-50 p-4 text-amber-900">
              Sign-in needs internet
            </p>
          )}
          {online && problem && (
            <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
              {problem}
            </p>
          )}

          <button
            type="submit"
            disabled={!online || busy}
            className="mt-2 min-h-12 rounded-xl bg-brand px-4 font-semibold text-white disabled:bg-slate-300 disabled:text-slate-600"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="text-slate-600">Forgot your password? Ask the owner.</p>
      </main>
    </div>
  )
}
