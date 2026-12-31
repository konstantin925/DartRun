-- Additive migration, run in the existing DartRun Supabase project after dispatch.sql.
-- Does not modify existing orders or any existing Auth passwords.
begin;
create table if not exists public.dartrun_customers (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username ~ '^[a-z0-9][a-z0-9_.-]{2,29}$'),
 email text not null,
 email_verified boolean not null default false,
 created_at timestamptz not null default now(),
 saved_address text not null default '' check(char_length(saved_address)<=150)
);
alter table public.dartrun_customers enable row level security;
revoke all on public.dartrun_customers from anon, authenticated;
grant select on public.dartrun_customers to authenticated;
grant update(saved_address) on public.dartrun_customers to authenticated;
grant select on public.dartrun_customers to service_role;
drop policy if exists dartrun_customer_self_read on public.dartrun_customers;
create policy dartrun_customer_self_read on public.dartrun_customers for select to authenticated using ((select auth.uid())=id);
drop policy if exists dartrun_customer_self_update on public.dartrun_customers;
create policy dartrun_customer_self_update on public.dartrun_customers for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);

-- Supabase Auth remains the sole password store. Username uniqueness is atomic.
create or replace function public.dartrun_create_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare uname text;
begin
 if not coalesce(new.raw_user_meta_data ? 'dartrun_username',false) then return new; end if;
 uname := lower(trim(new.raw_user_meta_data->>'dartrun_username'));
 if uname is null or uname !~ '^[a-z0-9][a-z0-9_.-]{2,29}$' or new.email is null then
  raise exception 'Invalid DartRun customer profile';
 end if;
 insert into public.dartrun_customers(id,username,email,email_verified)
 values(new.id,uname,lower(new.email),new.email_confirmed_at is not null);
 return new;
end;
$$;
revoke execute on function public.dartrun_create_customer() from public, anon, authenticated;
drop trigger if exists dartrun_create_customer on auth.users;
create trigger dartrun_create_customer after insert on auth.users for each row execute function public.dartrun_create_customer();

create or replace function public.dartrun_sync_customer_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 update public.dartrun_customers set email=lower(new.email), email_verified=new.email_confirmed_at is not null
 where id=new.id and new.email is not null;
 return new;
end;
$$;
revoke execute on function public.dartrun_sync_customer_email() from public, anon, authenticated;
drop trigger if exists dartrun_sync_customer_email on auth.users;
create trigger dartrun_sync_customer_email after update of email,email_confirmed_at on auth.users for each row execute function public.dartrun_sync_customer_email();

alter table public.dartrun_test_orders add column if not exists customer_id uuid references public.dartrun_customers(id) on delete set null;
create index if not exists dartrun_customer_orders_idx on public.dartrun_test_orders(customer_id,created_at desc);
-- Existing driver/service-role grants and RLS are unchanged.
grant select(id,customer_id,created_at,details,service,material_limit,payment_state,accepted_at) on public.dartrun_test_orders to authenticated;
drop policy if exists dartrun_customer_orders_read on public.dartrun_test_orders;
create policy dartrun_customer_orders_read on public.dartrun_test_orders for select to authenticated
using (customer_id=(select auth.uid()) and payment_state <> 'pending');
commit;
