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
Every tab of D is now chosen. The bar switches between the current D and the first approved D (D3).
Its Online button switches the phone offline.
All data is made up and lives in memory. A reload resets it.

Run it so phones on the same Wi-Fi can open it:

```
npm install
npm run dev
```

Open the `Network:` address that Vite prints on each phone.
