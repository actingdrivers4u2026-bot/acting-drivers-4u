-- Run this once in the Supabase SQL editor.
-- All access goes through the Next.js server using the service-role key.
-- RLS is enabled with no policies, so the public anon key can read and write nothing.

create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists drivers (
  id bigint generated always as identity primary key,
  name text not null,
  mobile text not null,
  is_woman boolean not null default false,
  hill_experienced boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists bookings (
  id bigint generated always as identity primary key,
  ref text not null unique,
  status text not null default 'new',
  name text not null,
  mobile text not null,
  car_model text not null,
  gear text not null,
  kind text not null,
  trip_type text not null,
  driver_pref text not null,
  start_date date not null,
  start_time time not null,
  end_date date,
  hours numeric,
  pickup text not null,
  drop_location text not null,
  total numeric not null,
  quote jsonb not null,
  lang text,
  driver_id bigint references drivers (id),
  created_at timestamptz not null default now()
);

create index if not exists bookings_created_idx on bookings (created_at desc);

alter table settings enable row level security;
alter table drivers enable row level security;
alter table bookings enable row level security;

-- Customer view and cancel (added later; safe to run on an existing database)
alter table bookings add column if not exists token_hash text;
alter table bookings add column if not exists cancel_reason text;
alter table bookings add column if not exists cancel_fee numeric;
alter table bookings add column if not exists cancelled_at timestamptz;
-- status values: new, assigned, cancelled, completed.
-- To assign a driver for now: add the driver in the `drivers` table, then on the booking row set
--   driver_id = <driver id> and status = 'assigned'. The customer's booking page then shows the driver.

-- Login by mobile OTP
create table if not exists users (
  mobile text primary key,
  name text,
  created_at timestamptz not null default now()
);
create table if not exists otps (
  mobile text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0
);
alter table bookings add column if not exists user_mobile text;
create index if not exists bookings_user_idx on bookings (user_mobile, created_at desc);
alter table users enable row level security;
alter table otps enable row level security;

-- Driver registration
alter table drivers add column if not exists dob date;
alter table drivers add column if not exists gender text;
alter table drivers add column if not exists address text;
alter table drivers add column if not exists city text;
alter table drivers add column if not exists pincode text;
alter table drivers add column if not exists licence_no text;
alter table drivers add column if not exists licence_expiry date;
alter table drivers add column if not exists aadhaar_last4 text;        -- only the last 4 digits are kept
alter table drivers add column if not exists experience_years int;
alter table drivers add column if not exists languages text[];
alter table drivers add column if not exists gears text[];
alter table drivers add column if not exists emergency_mobile text;
alter table drivers add column if not exists photo_path text;
alter table drivers add column if not exists licence_photo_path text;
alter table drivers add column if not exists aadhaar_photo_path text;
alter table drivers add column if not exists status text not null default 'pending';  -- pending, approved, rejected, suspended
alter table drivers add column if not exists rejected_reason text;
alter table drivers add column if not exists consent_at timestamptz;
create unique index if not exists drivers_mobile_key on drivers (mobile);

-- Private bucket for driver photos and documents (never public)
insert into storage.buckets (id, name, public) values ('driver-docs', 'driver-docs', false) on conflict (id) do nothing;

-- A booking can only be given to an approved driver.
-- If you added drivers by hand earlier, approve them first:  update drivers set status = 'approved' where id = ...;
create or replace function check_driver_approved() returns trigger language plpgsql as $$
begin
  if new.driver_id is not null and (tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id) then
    if not exists (select 1 from drivers where id = new.driver_id and status = 'approved') then
      raise exception 'Driver is not approved';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_driver_check on bookings;
create trigger bookings_driver_check before insert or update on bookings
  for each row execute function check_driver_approved();

-- Live trip tracking, payment and ratings
alter table bookings add column if not exists trip_started_at timestamptz;
alter table bookings add column if not exists trip_paused_ms bigint not null default 0;
alter table bookings add column if not exists trip_pause_started_at timestamptz;   -- set while paused
alter table bookings add column if not exists trip_finished_at timestamptz;
alter table bookings add column if not exists final_total numeric;
alter table bookings add column if not exists final_quote jsonb;
alter table bookings add column if not exists trip_inputs jsonb;                    -- bus fare / extra hours the driver entered
alter table bookings add column if not exists paid_method text;                     -- cash or upi
alter table bookings add column if not exists paid_at timestamptz;
-- booking status values: new, assigned, ongoing, completed, cancelled

create table if not exists trip_events (
  id bigint generated always as identity primary key,
  booking_ref text not null,
  type text not null,                 -- start, pause, resume, finish
  at timestamptz not null default now()
);
create index if not exists trip_events_ref_idx on trip_events (booking_ref, at);
alter table trip_events enable row level security;

create table if not exists ratings (
  id bigint generated always as identity primary key,
  booking_id bigint not null unique references bookings (id),
  driver_id bigint not null references drivers (id),
  user_mobile text not null,
  safety int not null check (safety between 1 and 5),
  punctuality int not null check (punctuality between 1 and 5),
  behaviour int not null check (behaviour between 1 and 5),
  car_care int not null check (car_care between 1 and 5),
  overall int not null check (overall between 1 and 5),
  comment text,
  hidden boolean not null default false,   -- set true to stop a comment from showing
  created_at timestamptz not null default now()
);
create index if not exists ratings_driver_idx on ratings (driver_id, created_at desc);
alter table ratings enable row level security;

-- Districts, admins and the admin audit log
alter table bookings add column if not exists district text;
alter table drivers add column if not exists district text;
create index if not exists bookings_district_idx on bookings (district, status);
create index if not exists drivers_district_idx on drivers (district, status);

create table if not exists admins (
  mobile text primary key,
  name text not null,
  role text not null check (role in ('super', 'area')),
  districts text[] not null default '{}',
  can_view_docs boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists admin_actions (
  id bigint generated always as identity primary key,
  admin_mobile text not null,
  action text not null,
  target text,
  detail jsonb,
  at timestamptz not null default now()
);
create index if not exists admin_actions_at_idx on admin_actions (at desc);
alter table admins enable row level security;
alter table admin_actions enable row level security;

-- ===== Part: admin feedback to drivers =====
-- drivers.status can now also be 'needs_update' (admin asked the driver to correct something).
create table if not exists driver_notes (
  id bigint generated always as identity primary key,
  driver_id bigint not null references drivers(id) on delete cascade,
  message text not null,
  by_mobile text not null,
  created_at timestamptz not null default now()
);
create index if not exists driver_notes_idx on driver_notes (driver_id, created_at desc);
alter table driver_notes enable row level security;

-- ===== Part: roles and the first super admin =====
-- Roles: super (everything, manages admins), admin (all districts), area (chosen districts only).
alter table admins drop constraint if exists admins_role_check;
alter table admins add constraint admins_role_check check (role in ('super', 'admin', 'area'));
-- You, the owner. Logs in with mobile number and OTP like everyone else, then lands on the admin dashboard.
insert into admins (mobile, name, role, districts, can_view_docs, active)
values ('8015559213', 'Super admin', 'super', '{}', true, true)
on conflict (mobile) do update set role = 'super', active = true;

-- ===== Part: places for "nearest driver" (filled later by a maps service; the app works without them) =====
alter table drivers add column if not exists base_lat double precision;
alter table drivers add column if not exists base_lng double precision;

-- Map points for pickup and drop, for choosing on a map later. All optional: old bookings stay as they are.
alter table bookings add column if not exists pickup_lat double precision;
alter table bookings add column if not exists pickup_lng double precision;
alter table bookings add column if not exists pickup_place_id text;   -- the map service's id for the place
alter table bookings add column if not exists drop_lat double precision;
alter table bookings add column if not exists drop_lng double precision;
alter table bookings add column if not exists drop_place_id text;

-- ===== Part: small driver photo for the customer screen =====
alter table drivers add column if not exists thumb_path text;

-- ===== Part: notifications (bell inside the app + push to the phone) =====
create table if not exists notifications (
  id bigserial primary key,
  mobile text not null,
  kind text not null,
  title text not null,
  body text not null,
  url text,
  ref text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_mobile_idx on notifications (mobile, created_at desc);
alter table notifications enable row level security;

-- One row per phone. Whoever logs in on that phone last owns the token.
create table if not exists push_tokens (
  token text primary key,
  mobile text not null,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_mobile_idx on push_tokens (mobile);
alter table push_tokens enable row level security;

-- Set when the "your trip starts soon" reminder has gone out, so it is sent once.
alter table bookings add column if not exists reminded_at timestamptz;

-- ===== Part: customer can ask for a driver from an earlier trip =====
alter table bookings add column if not exists preferred_driver_id bigint references drivers(id);

-- ===== Part: car insurance declaration and vehicle number =====
alter table bookings add column if not exists car_insured_at timestamptz;
alter table bookings add column if not exists vehicle_no text;
alter table bookings add column if not exists rc_insurance_checked_at timestamptz;
alter table bookings add column if not exists insurance_expiry date; -- optional, entered by the driver from the insurance paper
alter table bookings add column if not exists insurer text;
alter table bookings add column if not exists policy_no text;

-- ===== Part: speed, for when there are many bookings =====
create index if not exists bookings_driver_idx on bookings (driver_id, status);
create index if not exists bookings_status_date_idx on bookings (status, start_date);

-- ===== Part: driver commission =====
alter table bookings add column if not exists commission numeric;   -- set when the trip is finished
create table if not exists commission_payments (
  id bigint generated always as identity primary key,
  driver_id bigint not null references drivers (id),
  amount numeric not null check (amount > 0),
  note text,
  received_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists commission_payments_driver_idx on commission_payments (driver_id);
-- money waived by the admin while taking a payment; it clears dues like money does
alter table commission_payments add column if not exists discount numeric not null default 0;
alter table commission_payments drop constraint if exists commission_payments_amount_check;
alter table commission_payments drop constraint if exists commission_payments_value_check;
alter table commission_payments add constraint commission_payments_value_check check (amount >= 0 and discount >= 0 and amount + discount > 0);
alter table commission_payments enable row level security;
grant all on commission_payments to service_role;

-- ===== Part: let the app's server key use the tables (new Supabase projects do not do this by themselves) =====
-- Only service_role (server side). The public key still gets nothing.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ===== Part: book a driver for somebody else =====
alter table bookings add column if not exists rider_name text;
alter table bookings add column if not exists rider_mobile text;

-- ===== Part: one driving licence, one driver account =====
create unique index if not exists drivers_licence_key on drivers (licence_no) where licence_no is not null;
