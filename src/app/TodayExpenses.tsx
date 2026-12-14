import { useState } from 'react'
import type { ExpenseLine } from '../data/expenses'
import { peso, signedPeso } from '../data/money'
import { useDeleteRecord } from '../data/station'
import { clockTime, storedTime } from '../data/when'
import { AmountRow, EmptyNote, ItemList, NewButton } from '../ui/List'
import { SectionHeading } from '../ui/Section'
import { FixedRecordSheet } from './FixedRecordSheet'
import { LogExpenseSheet } from './LogExpenseSheet'

/**
 * The Expenses view of Today: variant EC on the prototype branch (ticket #18). Expenses today as the main number, with
 * today's Net income on its right, then New expense and today's Expenses.
 */
export function TodayExpenses({ expenses, revenueCentavos, staffId, onDone }: { expenses: ExpenseLine[]; revenueCentavos: number; staffId: string; onDone: (message: string) => void }) {
  const [logging, setLogging] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = expenses.find((e) => e.id === openId)
  const deleteExpense = useDeleteRecord('expenses', staffId)
  const spent = expenses.reduce((sum, e) => sum + e.amount_centavos, 0)
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <section aria-label="Expenses today" className="flex items-end gap-4 rounded-2xl bg-brand-dark p-4 text-white shadow-sm">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white">Expenses today</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{peso(spent)}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-1 border-l border-white/30 pl-4">
            <p className="text-sm text-white">Net income</p>
            <p className="text-xl font-bold tabular-nums">{signedPeso(revenueCentavos - spent)}</p>
          </div>
        </section>
        <NewButton label="New expense" onClick={() => setLogging(true)} />
      </div>

      <section aria-labelledby="todays-expenses" className="flex flex-col gap-3">
        <SectionHeading id="todays-expenses">Today’s expenses</SectionHeading>
        {expenses.length === 0 ? (
          <EmptyNote>No expenses yet today.</EmptyNote>
        ) : (
          <ItemList label="Today’s expenses">
            {expenses.map((e) => (
              <AmountRow
                key={e.id}
                headline={e.title}
                detail={e.logged_by_name ? `by ${e.logged_by_name}` : ''}
                amount={peso(e.amount_centavos)}
                meta={clockTime(storedTime(e.logged_at))}
                onOpen={() => setOpenId(e.id)}
              />
            ))}
          </ItemList>
        )}
      </section>

      {logging && (
        <LogExpenseSheet
          staffId={staffId}
          onClose={() => setLogging(false)}
          onLogged={(amount) => {
            setLogging(false)
            onDone(`Expense logged | ${peso(amount)}`)
          }}
        />
      )}
      {open && (
        <FixedRecordSheet
          kind="expense"
          title={open.title}
          amountCentavos={open.amount_centavos}
          details={[['Logged', `${clockTime(storedTime(open.logged_at))}${open.logged_by_name ? ` by ${open.logged_by_name}` : ''}`]]}
          effect="It stops counting in Net income."
          onDelete={() => deleteExpense(open.id)}
          onClose={() => setOpenId(null)}
          onDeleted={() => {
            setOpenId(null)
            onDone(`Deleted ${open.title}`)
          }}
        />
      )}
    </div>
  )
}
