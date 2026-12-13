# PROTOTYPE: Alzar screen design (throwaway)

This folder is a throwaway prototype for the ticket
"Prototype the screen design for small phones" (map #1, ausdotsn50/alzar-web-migrate#10).
It lives only on the branch `prototype/screen-design` and never merges to `main`.

Three structurally different variants of the app frame, Home, and Log order,
switchable with `?variant=A|B|C` or the dark bar at the bottom.
All data is made up and lives in memory. A reload resets it.

Run it so phones on the same Wi-Fi can open it:

```
npm install
npm run dev
```

Open the `Network:` address that Vite prints on each phone.
