/** A small turning ring beside a name that is still loading (#120). It stays still when the phone asks for less motion. */
export function Spinner({ label }: { label: string }) {
  return <span role="status" aria-label={label} className="inline-block h-5 w-5 shrink-0 rounded-full border-2 border-slate-300 border-t-brand motion-safe:animate-spin" />
}

/** The classes of figures and lists that wait for new rows: light gray, until the rows arrive. */
export const fadedWhile = (late: boolean) => `transition-opacity ${late ? 'opacity-40 grayscale' : ''}`
