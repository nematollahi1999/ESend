-- PRD section 12, as far as Milestone 2 needs it. Versions, API keys, variants, sending
-- domains, jobs and deliveries come with their own milestones.

create table "user" (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- In lower case.
  email text not null unique,
  email_verified boolean not null default false,
  -- Empty until the person chooses one from a link sent to the address.
  password_hash text,
  created_at timestamptz not null default now()
);

-- Only hashes of the random values are kept, so that reading the database gives nobody
-- a way in.
create table session (
  token_hash bytea primary key,
  user_id uuid not null references "user" (id) on delete cascade,
  expires_at timestamptz not null
);
create index session_of_user on session (user_id);

-- The one-time link on which a password is chosen.
create table email_token (
  token_hash bytea primary key,
  user_id uuid not null references "user" (id) on delete cascade,
  expires_at timestamptz not null
);
create index email_token_user on email_token (user_id);

create table workspace (
  id uuid primary key default gen_random_uuid(),
  -- In addresses. Unique over all accounts.
  slug text not null unique,
  name text not null,
  status text not null default 'active',
  -- The data this workspace's app can send, offered in the builder.
  merge_fields jsonb not null default '[]',
  -- Who made it. It counts towards that account's limit, whoever owns it now.
  created_by uuid references "user" (id) on delete set null,
  created_at timestamptz not null default now()
);

create table member (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace (id) on delete cascade,
  -- Who was added, in lower case.
  email text not null,
  -- Empty until that person, having confirmed this address, next uses the app.
  user_id uuid references "user" (id) on delete cascade,
  role text not null check (role in ('owner', 'editor')),
  created_at timestamptz not null default now(),
  unique (workspace_id, email),
  unique (workspace_id, user_id)
);
create index member_user on member (user_id);

create table design_system (
  workspace_id uuid primary key references workspace (id) on delete cascade,
  values jsonb not null,
  updated_at timestamptz not null default now()
);

create table template (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace (id) on delete cascade,
  slug text not null,
  title text not null,
  -- As the list of templates shows it. The renderer works it out when a design is saved.
  subject text not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, slug)
);

create table template_draft (
  template_id uuid primary key references template (id) on delete cascade,
  design jsonb not null,
  sample jsonb not null,
  edited_by uuid references "user" (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Images of a workspace. They are uploaded from Milestone 3.
create table asset (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace (id) on delete cascade,
  url text not null,
  width integer not null,
  height integer not null,
  alt text not null default '',
  created_at timestamptz not null default now()
);
create index asset_workspace on asset (workspace_id);
