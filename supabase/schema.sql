-- SpareLink 360 - Phase 1 database foundation
-- Run this in Supabase SQL Editor. This creates the core tables and basic Row Level Security.

create extension if not exists pgcrypto;

create type public.organization_type as enum ('factory', 'manufacturer', 'dealer', 'repair_shop');
create type public.inventory_condition as enum ('new', 'unused_surplus', 'used', 'refurbished', 'repaired');
create type public.inventory_visibility as enum ('private', 'network', 'public');
create type public.listing_status as enum ('draft', 'pending_verification', 'active', 'paused', 'sold');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization_type public.organization_type not null,
  gstin text,
  email text,
  phone text,
  address text,
  city text not null default 'Nagpur',
  industrial_area text,
  latitude double precision,
  longitude double precision,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'under_review', 'verified', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null default 'owner'
    check (member_role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  part_name text not null,
  part_number text,
  manufacturer text,
  category text not null,
  model text,
  specifications jsonb not null default '{}'::jsonb,
  quantity integer not null default 0 check (quantity >= 0),
  unit text not null default 'piece',
  price numeric(12,2) check (price is null or price >= 0),
  currency text not null default 'INR',
  condition public.inventory_condition not null,
  visibility public.inventory_visibility not null default 'network',
  photo_urls text[] not null default '{}',
  listing_status public.listing_status not null default 'draft',
  stock_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.spare_part_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_organization_id uuid not null references public.organizations(id),
  requested_by uuid not null references public.profiles(id),
  part_name text not null,
  part_number text,
  manufacturer text,
  category text,
  required_specifications jsonb not null default '{}'::jsonb,
  quantity integer not null default 1 check (quantity > 0),
  acceptable_conditions public.inventory_condition[] not null default array['new']::public.inventory_condition[],
  urgency text not null default 'normal' check (urgency in ('normal', 'urgent', 'critical')),
  notes text,
  photo_urls text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'matched', 'contacted', 'fulfilled', 'cancelled')),
  created_at timestamptz not null default now()
);

create table public.request_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.spare_part_requests(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id),
  seller_organization_id uuid not null references public.organizations(id),
  message text,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (request_id, inventory_item_id)
);

create index inventory_part_number_idx on public.inventory_items (part_number);
create index inventory_category_idx on public.inventory_items (category);
create index inventory_org_idx on public.inventory_items (organization_id);
create index inventory_specs_idx on public.inventory_items using gin (specifications);
create index requests_part_number_idx on public.spare_part_requests (part_number);


-- Create a profile automatically when a new auth account is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', 'SpareLink User'))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Create an organization and its owner membership atomically.
-- Users cannot add themselves to an existing organization directly.
create or replace function public.create_organization(
  p_name text,
  p_type public.organization_type,
  p_phone text default null,
  p_city text default 'Nagpur',
  p_industrial_area text default null,
  p_address text default null,
  p_gstin text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_org_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to create an organization';
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Organization name is required';
  end if;

  insert into public.organizations
    (name, organization_type, phone, city, industrial_area, address, gstin)
  values
    (trim(p_name), p_type, p_phone, coalesce(nullif(trim(p_city), ''), 'Nagpur'),
     p_industrial_area, p_address, p_gstin)
  returning id into new_org_id;

  insert into public.organization_members (organization_id, user_id, member_role)
  values (new_org_id, auth.uid(), 'owner');

  return new_org_id;
end;
$$;

grant execute on function public.create_organization(text, public.organization_type, text, text, text, text, text) to authenticated;

-- Helper: is the signed-in user a member of this organization?
create or replace function public.is_org_member(org_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org_id and m.user_id = auth.uid()
  );
$$;

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.inventory_items enable row level security;
alter table public.spare_part_requests enable row level security;
alter table public.request_responses enable row level security;

create policy "Users can view own profile" on public.profiles
for select to authenticated using (id = auth.uid());
create policy "Users can insert own profile" on public.profiles
for insert to authenticated with check (id = auth.uid());
create policy "Users can update own profile" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Members can view their organizations" on public.organizations
for select to authenticated using (public.is_org_member(id));
create policy "Members can update their organizations" on public.organizations
for update to authenticated using (public.is_org_member(id)) with check (public.is_org_member(id));

create policy "Members can view organization membership" on public.organization_members
for select to authenticated using (public.is_org_member(organization_id) or user_id = auth.uid());

create policy "Members manage inventory" on public.inventory_items
for all to authenticated
using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

-- Network/public listings can be read by signed-in users. Private listings are owner-only.
create policy "Users can discover shared active inventory" on public.inventory_items
for select to authenticated
using (
  listing_status = 'active'
  and visibility in ('network', 'public')
  and exists (
    select 1 from public.organizations o
    where o.id = organization_id and o.verification_status = 'verified'
  )
);

create policy "Request owner can view own requests" on public.spare_part_requests
for select to authenticated using (requested_by = auth.uid());
create policy "Organization members can create requests" on public.spare_part_requests
for insert to authenticated with check (
  requested_by = auth.uid() and public.is_org_member(buyer_organization_id)
);
create policy "Request owner can update own requests" on public.spare_part_requests
for update to authenticated using (requested_by = auth.uid()) with check (requested_by = auth.uid());

create policy "Request participants can view responses" on public.request_responses
for select to authenticated using (
  exists (select 1 from public.spare_part_requests r where r.id = request_id and r.requested_by = auth.uid())
  or public.is_org_member(seller_organization_id)
);
create policy "Seller members can respond" on public.request_responses
for insert to authenticated with check (public.is_org_member(seller_organization_id));

-- NOTE: Admin review, controlled contact disclosure, transactional stock reservation,
-- storage policies, and more granular staff permissions are follow-on hardening tasks.
