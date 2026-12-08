-- Instagram Login: one connected Instagram professional account per creator, used to read their
-- real follower demographics. Safe to run more than once.
--
-- The access token is stored encrypted by the app (AES-256-GCM, key in INSTAGRAM_TOKEN_KEY).
-- Only the server's service-role key reads or writes this table: RLS is on with no policies.

create table if not exists instagram_connections (
  talent_id uuid primary key references talent_profiles (id) on delete cascade,
  ig_user_id text not null unique,          -- the Instagram professional account id (insights use it)
  app_scoped_id text,                       -- the id Meta sends in deauthorize / data-deletion callbacks
  username text not null,
  account_type text,                        -- BUSINESS | MEDIA_CREATOR
  token_ciphertext text not null,
  token_expires_at timestamptz not null,
  scopes text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'needs_reconnect')),
  last_error text,
  connected_at timestamptz not null default now(),
  token_refreshed_at timestamptz not null default now(),
  last_synced_at timestamptz
);
create index if not exists instagram_connections_expiry on instagram_connections (token_expires_at) where status = 'active';

alter table instagram_connections enable row level security;

