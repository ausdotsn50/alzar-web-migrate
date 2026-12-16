-- Ticket #96: save a Customer with no address, because the paper often has none.
-- A missing address is empty text, never null, because the old version of the app shows null as a word.
-- This only loosens a rule: every Customer that the old version sends still passes. A Customer still needs a name.

alter table public.customers drop constraint customers_address_check;

-- An upload with no address saves empty text.
alter table public.customers alter column address set default '';
