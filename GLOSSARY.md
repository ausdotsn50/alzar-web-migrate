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
A person saved in the app by name and address, for whom an **Order** is logged.
_Avoid_: Client, buyer

**Order**:
One sale of one **Product** in a given quantity, logged at a point in time. It is either a **Walk-in order** or a **Delivery order**. An **Order** never changes after staff log it. To correct one, staff **Delete** it and log it again.
_Avoid_: Transaction, purchase, sale

**Walk-in order**:
An **Order** that the person buying picks up at the **Station**. It costs the base price per unit. Most have no **Customer**. If staff choose one, it has that **Customer**.
_Avoid_: Pickup

**Delivery order**:
An **Order** that the **Station** brings to a saved **Customer**. It costs the base price plus the **Delivery fee** per unit.
_Avoid_: Deliver (as a noun)

**Delivery fee**:
The extra amount added to each unit of a **Delivery order**, set by staff for the whole **Station** (₱5 at the start). A new fee applies only to **Orders** logged after the change.
_Avoid_: Delivery charge, shipping

**Station setting**:
The one record of settings that the whole **Station** shares: the **Delivery fee**, and the oldest app version that may run.
_Avoid_: Config, preferences

**Business day**:
The period from midnight to midnight, Philippine time, to which an **Order** or an **Expense** belongs by the time staff logged it.
_Avoid_: Date, shift

## Money

**Revenue**:
The total price of the **Orders** in a period that are not deleted. Every **Order** counts as paid.
_Avoid_: Sales, gross income, income

**Expense**:
Money the **Station** spends, logged by staff with a title, an amount in pesos, and the time of logging. Like an **Order**, it never changes after staff log it. To correct one, staff **Delete** it and log it again.
_Avoid_: Cost, outflow, transaction

**Net income**:
**Revenue** minus **Expenses** for the same period. It can be below zero.
_Avoid_: Profit, earnings

**Sales report**:
The page that shows **Revenue**, **Expenses**, and **Net income** for a date range that staff choose, and exports them as a file.
_Avoid_: Report, summary, ledger

## Access

**Staff member**:
A person who has their own login to Alzar. Every **Staff member** can do everything in the app, and every change records the **Staff member** who made it.
_Avoid_: User, account, admin, device

**Change log**:
The full record of every change to a **Product**, **Customer**, **Order**, **Expense**, or the **Delivery fee**: what changed, from which value to which value, by which **Staff member**, and when. Each line keeps the phone time of the change, not the time of the sync.
_Avoid_: Audit trail, activity feed, history

## Deleting

**Delete**:
Hiding a **Product**, **Customer**, **Order**, or **Expense** so that the app treats it as gone. For 30 days, a **Restore** can still bring it back. A deleted **Order** does not count in **Revenue**, a deleted **Expense** does not count in **Net income**, and deleting a **Customer** or a **Product** also deletes all of its **Orders**.
_Avoid_: Remove, archive, soft delete

**Restore**:
Undoing a **Delete** within 30 days, which brings back the item together with the **Orders** that the **Delete** took with it.
_Avoid_: Undelete, recover

**Wipe**:
The permanent removal of a deleted item, its deleted **Orders**, and their lines in the **Change log**, 30 days after the **Delete**. A wiped item stays in **Backups** until they expire, at most 30 days later.
_Avoid_: Purge, hard delete

## Backups

**Backup**:
A nightly copy of all of the **Station**'s data, deleted items included, kept outside the app for 30 days. It exists to rebuild the data after a failure, not to undo a single **Delete**.
_Avoid_: Snapshot, export

**Rebuild from backup**:
Loading the latest **Backup** into a new, empty shared database after the old one is lost or damaged. The app then moves to the new database. **Orders** that reached the shared database after that **Backup** are lost, and staff log them again.
_Avoid_: Restore, recover, rollback
