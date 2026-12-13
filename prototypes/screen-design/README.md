# PROTOTYPE: Alzar screen design (throwaway)

This folder is a throwaway prototype for the ticket
"Prototype the screen design for small phones" (map #1, ausdotsn50/alzar-web-migrate#10).
It lives only on the branch `prototype/screen-design` and never merges to `main`.

Round 1 (decided): variants of the app frame, Home, and Log order, `?variant=A|B|C|D|D1|D2|E`.
The owner approved D (closed issue #10).

Round 2 (open): three variants of the Products tab inside D, `?variant=PA|PB|PC`.
The bar at the bottom switches between them.
All data is made up and lives in memory. A reload resets it.

Run it so phones on the same Wi-Fi can open it:

```
npm install
npm run dev
```

Open the `Network:` address that Vite prints on each phone.
