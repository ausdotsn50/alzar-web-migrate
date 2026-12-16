# Design principles

These rules keep the Alzar screens easy to read. Staff read the screens fast, between Orders, on small phones. The owner approved these rules on 2026-12-13, after a readability review of prototype variant D (Register tab and Today tab).

Every new or changed screen follows these rules. Every screen also needs the owner's approval on real phones before it merges to `main`.

## Type scale

| Role | Size and weight | Use |
|---|---|---|
| Main number | 36 px, bold | One per screen only, for example Net income on the Log book |
| Sheet title | 20 px, bold for the name, regular gray for the price | The product name and its price at the top of the Log order sheet, so staff can read both before they log. The owner lowered it from 24 px on 2026-12-14, after trying the sheet on the preview |
| Title | 20 px, bold | Header title |
| Section heading | 16 px, bold, all capitals, wide letter spacing | For example "BY PRODUCT" and "ORDERS". Write the words in sentence case and let the style show them in capitals, so screen readers read words |
| Hour heading | 14 px, semibold, gray, on a thin line | For example "7 PM". The line runs to the right edge and the text lines up with the cards |
| Body | 16 px, regular or semibold | Names, products, amounts |
| Secondary | 14 px, regular, gray | Customer and type, time, who logged an expense |
| Small | 12 px, semibold | Chips and tab labels only, never text that staff read |

## Rules

1. Use three weights only: regular (400), semibold (600), and bold (700).
2. Use these spacing steps only: 4, 8, 12, 16, 24, and 32 px.
3. Give each card 16 px of padding. Put 8 px between items in a list, 16 px between groups, and 32 px between sections.
4. Make each step down in importance a clear change in size or color. A difference of 2 px is not enough.
5. Put a label or a unit next to every number, for example "9 sold".
6. If a name that staff read is too long, wrap it to two lines. Do not cut it off.
7. If a peso amount is the answer, show it in bold. If it is a reference price, show it in regular gray. Amounts with the same role have the same size.
8. Give a card three lines at most. Each line has one job.
9. Give text a contrast of 4.5:1 or more against its real background. Give icons 3:1 or more.
10. Before a screen goes to the phones, look at it at 360 px wide.

## Cards and lists

These rules come from a review of list and card guidance (Nielsen Norman Group, Material Design, Shopify Polaris). The owner approved them on 2026-12-13.

1. Use a card only for a summary figure, such as Net income, or for a tile that staff tap, such as a product on the Walk-in tab.
2. Put items of one kind, such as orders, products, and By product, in one list for each group. Separate the rows with a thin line.
3. Give every row the same parts: a bold headline, one gray line under it, and one column on the right.
4. In the right column, show the amount over its time, or show action icons. Do not show both.
5. Keep at least 24 px between the text on the left and the column on the right.
6. Show in a row only what tells it apart from the other rows. Put details that staff rarely need in a sheet that opens when they tap the row, for example who logged an order.
7. Put each part in the same place on every tile. On a Walk-in tile, the icon and the name are at the top and the price is at the bottom.
8. Give each action one place on a screen. If a row has an edit icon or a delete icon, the sheet that opens from the row does not repeat that action. For example, Delete for a product or a customer is only the trash icon on its row.
9. End a row that opens a page or a sheet of its own, such as a menu row on More, with a chevron (>). A row for an item with actions ends in action icons instead. A chevron never sits next to icons.

## Words and symbols

1. In screen text, write "order", "customer", and "product" in lowercase, for example "8 orders" and "Choose a customer". Use a capital letter only at the start of a sentence, a heading, or a tab name. The glossary writes these words with a capital letter because there they name terms.
2. Do not use the middle dot (·) to separate items. Use a vertical bar with one space on each side, for example "7:18 PM | by Ben".
