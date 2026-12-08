-- Creator lists: named collections an agency keeps of creators (e.g. "Diwali gifting", "Pune food").
-- One list per org can be the favourites list ("My creators"). Lists are private to the org.
create table if not exists talent_lists (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  is_favourites boolean not null default false,
  created_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists talent_lists_org on talent_lists (org_id);
create unique index if not exists talent_lists_one_fav on talent_lists (org_id) where is_favourites;

create table if not exists talent_list_items (
  list_id uuid not null references talent_lists (id) on delete cascade,
  talent_id uuid not null references talent_profiles (id) on delete cascade,
  added_by uuid references profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (list_id, talent_id)
);
create index if not exists talent_list_items_talent on talent_list_items (talent_id);

alter table talent_lists enable row level security;
alter table talent_list_items enable row level security;

drop policy if exists lists_read on talent_lists;
create policy lists_read on talent_lists for select to authenticated using (has_perm(org_id, 'talent.view'));
drop policy if exists lists_write on talent_lists;
create policy lists_write on talent_lists for all to authenticated
  using (has_perm(org_id, 'talent.view')) with check (has_perm(org_id, 'talent.view'));

drop policy if exists list_items_read on talent_list_items;
create policy list_items_read on talent_list_items for select to authenticated
  using (exists (select 1 from talent_lists l where l.id = list_id and has_perm(l.org_id, 'talent.view')));
drop policy if exists list_items_write on talent_list_items;
create policy list_items_write on talent_list_items for all to authenticated
  using (exists (select 1 from talent_lists l where l.id = list_id and has_perm(l.org_id, 'talent.view')))
  with check (exists (select 1 from talent_lists l where l.id = list_id and has_perm(l.org_id, 'talent.view')));
