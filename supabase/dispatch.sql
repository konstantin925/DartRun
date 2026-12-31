-- Run once in a dedicated DartRun Supabase project. No browser access.
create table if not exists public.dartrun_test_orders (
 id text primary key check (id ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 details jsonb not null,
 service integer not null check(service between 2500 and 7500),
 material_limit integer not null check(material_limit between 0 and 100000),
 payment_intent text unique,
 payment_state text not null default 'pending' check(payment_state in ('pending','authorized','captured','canceled')),
 accepted_at timestamptz,
 email_state text not null default 'pending' check(email_state in ('pending','sending','queued','failed')),
 sms_state text not null default 'pending' check(sms_state in ('pending','sending','queued','failed'))
);
alter table public.dartrun_test_orders enable row level security;
revoke all on public.dartrun_test_orders from anon, authenticated;
grant select, insert, update on public.dartrun_test_orders to service_role;
create index if not exists dartrun_test_orders_inbox_idx on public.dartrun_test_orders (created_at desc) where payment_state <> 'pending';
