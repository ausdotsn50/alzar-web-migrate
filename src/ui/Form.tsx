import { useId, useState, type Ref } from 'react'

// The parts that the New and Edit sheets share.

/** The style of a text field: 16 px or larger text, a 2 px border that turns brand blue on focus. */
export const fieldClass = 'w-full rounded-xl border-2 border-brand-line bg-white px-3 outline-none placeholder:text-slate-500 focus:border-brand'

/**
 * Runs a save once at a time. `saving` blocks a second tap while the first runs.
 * `failed` turns on when the save throws, so the sheet can say that it did not save on this phone.
 */
export function useSave<T>(save: () => Promise<T>, onSaved: (result: T) => void): { saving: boolean; failed: boolean; run: () => Promise<void> } {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const run = async () => {
    setSaving(true)
    setFailed(false)
    try {
      onSaved(await save())
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  return { saving, failed, run }
}

/** The big button at the foot of a sheet. While something is missing, it names what to enter and stays off. */
export function SaveButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-14 w-full rounded-xl bg-brand px-4 text-xl font-bold text-white active:bg-brand-dark disabled:bg-slate-200 disabled:text-slate-600"
    >
      {label}
    </button>
  )
}

/**
 * A labelled peso field with a ₱ sign, for amounts such as a price or the Delivery fee. It keeps only digits and one
 * point, so the phone shows the number pad. The hint under it, if any, is read with the field by screen readers.
 */
export function PesoField({
  label,
  value,
  onChange,
  hint,
  inputRef,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  inputRef?: Ref<HTMLInputElement>
}) {
  const fieldId = useId()
  const hintId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="font-semibold text-slate-600">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-slate-600" aria-hidden>
          ₱
        </span>
        <input
          ref={inputRef}
          id={fieldId}
          inputMode="decimal"
          aria-describedby={hint ? hintId : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
          className={`${fieldClass} h-12 pl-8 tabular-nums`}
        />
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-slate-600">
          {hint}
        </p>
      )}
    </div>
  )
}
