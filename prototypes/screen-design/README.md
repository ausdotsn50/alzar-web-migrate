# PROTOTYPE: Alzar screen design (throwaway)

This folder is a throwaway prototype for the ticket
"Prototype the screen design for small phones" (map #1, ausdotsn50/alzar-web-migrate#10).
It lives only on the branch `prototype/screen-design` and never merges to `main`.

Round 1 (decided): variants of the app frame, Home, and Log order, `?variant=A|B|C|D|D1|D2|E`.
The owner approved D (closed issue #10).

Round 2 (decided): three variants of the Products tab, `?variant=PA|PB|PC`. The owner chose PA,
then a card revision of D (`?variant=D`, the approved first D is `?variant=D3`).

Round 3 (decided): three variants of the Customers tab, `?variant=CA|CB|CC`. The owner chose CA.

Round 4 (decided): three variants of the More tab, `?variant=MA|MB|MC`. The owner chose MA.
Every tab of D is now chosen.

Round 5 (decided): the Expense screens and the Sales report page, for the ticket
"Prototype the Expense screens and the Sales report page" (ausdotsn50/alzar-web-migrate#18).
`?variant=EA|EB|EC`:

- EA: an Expenses tab, so the tab bar has six tabs.
- EB: Log expense on Register. Today shows Expenses, Net income, and today's expenses.
- EC: Today has a switch between Sales and Expenses.

All three share the Log expense sheet, the expense sheet with Delete, and the More menu with
Sales report (with Export to an `.xlsx` file) and Change password. The Change log follows ticket #17.
The owner chose EC, with smaller past-title chips and By day rows that read "Rev: | Exp:" without "net".
The bar's Online button switches the phone offline. Back online, waiting changes take 6 seconds to sync.
The current D (`?variant=D`) and the first approved D (`?variant=D3`) still open by URL.
All data is made up and lives in memory. A reload resets it.

Run it so phones on the same Wi-Fi can open it:

```
npm install
npm run dev
```

Open the `Network:` address that Vite prints on each phone.
