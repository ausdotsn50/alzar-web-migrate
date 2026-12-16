# Alzar

Alzar is a point-of-sale app for a water refilling station in Allen, Northern Samar. Staff use it to log orders and see how the day is going.

## Language

**Station**:
The water refilling business that uses Alzar.
_Avoid_: Shop, store

**Product**:
An item the **Station** sells, such as a refill of a given container, with a base price in pesos.
_Avoid_: Item, SKU

**Customer**:
A person saved in the app by name, and by address if staff know it. A **Customer** can have **Orders** and **Utang**.
_Avoid_: Client, buyer

**Order**:
One sale of one **Product** in a given quantity, logged at a point in time. Every **Order** is a **Walk-in order**. An **Order** never changes after staff log it. To correct one, staff **Delete** it and log it again.
_Avoid_: Transaction, purchase, sale

**Walk-in order**:
An **Order** that the person buying picks up at the **Station**. It costs the base price per unit. Most have no **Customer**. If it is **Utang**, it needs one.
_Avoid_: Pickup

**Delivery count**:
The number of units of one **Product** that employees delivered on one **Business day**, as written in the log book. Each unit costs the base price plus the **Delivery fee**.
_Avoid_: Delivery order, delivery total, employee total, daily total

**Delivery fee**:
The extra amount added to each unit of a **Delivery count** or a delivery **Utang**, set by staff for the whole **Station** (₱5 at the start). A new fee applies only to entries logged after the change.
_Avoid_: Delivery charge, shipping

**Station setting**:
The one record of settings that the whole **Station** shares: the **Delivery fee**, and the oldest app version that may run.
_Avoid_: Config, preferences

**Business day**:
The period from midnight to midnight, Philippine time. An **Order** belongs to the day when staff logged it. A **Delivery count**, an **Expense**, a delivery **Utang**, and an **Utang payment** belong to the day that staff choose, which is today by default and never a future day.
_Avoid_: Date, shift

## Money

**Revenue**:
The total price of the **Orders** and **Delivery counts** in a period that are not deleted. An **Utang** sale counts on the day of the sale, and an **Utang payment** never counts.
_Avoid_: Sales, gross income, income

**Expense**:
Money the **Station** spends, logged by staff with a title, an amount in pesos, and a **Business day**. Like an **Order**, it never changes after staff log it. To correct one, staff **Delete** it and log it again.
_Avoid_: Cost, outflow, transaction

**Net income**:
**Revenue** minus **Expenses** for the same period. It can be below zero.
_Avoid_: Profit, earnings

**Sales report**:
The page that shows **Revenue**, **Expenses**, and **Net income** for a date range that staff choose, and exports them as a file.
_Avoid_: Report, summary, ledger

## Utang

**Utang**:
One sale that a **Customer** did not pay for at the time. It is either a whole **Walk-in order**, or units of one **Product** delivered to that **Customer** on one **Business day**. The units of a delivery **Utang** are already in the **Delivery count**, so it adds nothing to **Revenue**. **Utang** from before the **Station** used the app has no **Delivery count**, and it also adds nothing to **Revenue**.
_Avoid_: Debt, credit, loan, unpaid order

**Utang payment**:
Money that a **Customer** pays against their **Balance**, in any amount up to that **Balance**. It does not belong to one **Utang**.
_Avoid_: Collection, settlement, partial payment

**Balance**:
Everything that a **Customer** still owes: their **Utang**, minus their **Utang payments** and **Write-offs**.
_Avoid_: Total utang, amount due, outstanding

**Write-off**:
The clearing of the whole **Balance** of a **Customer** who will not pay. **Revenue** and **Net income** stay the same.
_Avoid_: Forgiveness, cancellation, bad debt

## Access

**Staff member**:
A person who has their own login to Alzar. Every **Staff member** can do everything in the app, and every change records the **Staff member** who made it.
_Avoid_: User, account, admin, device

**Change log**:
The full record of every change to a **Product**, **Customer**, **Order**, **Expense**, **Delivery count**, **Utang**, **Utang payment**, **Write-off**, or the **Delivery fee**: what changed, from which value to which value, by which **Staff member**, and when. Each line keeps the phone time of the change, not the time of the sync.
_Avoid_: Audit trail, activity feed, history

## Deleting

**Delete**:
Hiding a **Product**, **Customer**, **Order**, **Expense**, **Delivery count**, **Utang**, **Utang payment**, or **Write-off** so that the app treats it as gone. For 30 days, a **Restore** can still bring it back. A deleted entry does not count in **Revenue**, **Net income**, or a **Balance**. The **Delete** of a **Customer** or a **Product** also deletes the entries that belong to it. An **Utang payment** and a **Write-off** belong to a **Customer**, never to a **Product**.
_Avoid_: Remove, archive, soft delete

**Restore**:
Undoing a **Delete** within 30 days, which brings back the item together with the entries that the **Delete** took with it.
_Avoid_: Undelete, recover

**Wipe**:
The permanent removal of a deleted item, its deleted entries, and their lines in the **Change log**, 30 days after the **Delete**. A wiped item stays in **Backups** until they expire, at most 30 days later.
_Avoid_: Purge, hard delete

## Backups

**Backup**:
A nightly copy of all of the **Station**'s data, deleted items included, kept outside the app for 30 days. It exists to rebuild the data after a failure, not to undo a single **Delete**.
_Avoid_: Snapshot, export

**Rebuild from backup**:
Loading the latest **Backup** into a new, empty shared database after the old one is lost or damaged. The app then moves to the new database. **Orders** that reached the shared database after that **Backup** are lost, and staff log them again.
_Avoid_: Restore, recover, rollback
