-- Ticket #24: a Product needs a base price above ₱0, the same rule as on the phone.
alter table public.products drop constraint products_base_price_centavos_check;
alter table public.products add constraint products_base_price_centavos_check check (base_price_centavos > 0);

-- An Order total can pass the 32-bit limit (₱21,474,836.47): the phone takes prices up to ₱99,999.99 and quantities
-- up to 9,999. A refused upload stays first in the phone's queue and blocks every change behind it, so the total
-- becomes a 64-bit number, and the check works it out in 64 bits too.
alter table public.orders drop constraint total_is_price_and_fee_times_quantity;
alter table public.orders alter column total_centavos type bigint;
alter table public.orders add constraint total_is_price_and_fee_times_quantity
  check (total_centavos = (unit_price_centavos::bigint + delivery_fee_centavos) * quantity);
