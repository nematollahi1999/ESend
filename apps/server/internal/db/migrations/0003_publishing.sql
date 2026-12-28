-- Milestone 4: published versions and the keys that apps call the API with.

-- A published copy of a template. It is never changed: what an app is sent stays as it was
-- until someone publishes again.
create table template_version (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references template (id) on delete cascade,
  major integer not null,
  minor integer not null,
  title text not null,
  -- What it was made from: the design, the look and the sample data, as they then were.
  design jsonb not null,
  design_system jsonb not null,
  variants jsonb not null,
  sample jsonb not null,
  -- The fields it takes, and the same as JSON Schema. `json`, so that their order is kept:
  -- what is wrong with data is said in the order of the template.
  schema json not null,
  json_schema json not null,
  -- The email, still holding tokens.
  html text not null,
  body text not null,
  subject text not null,
  preview text not null,
  published_by uuid references "user" (id) on delete set null,
  published_at timestamptz not null default now(),
  unique (template_id, major, minor)
);

-- Only a hash of a key is kept, and enough of its start to tell keys apart.
create table api_key (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace (id) on delete cascade,
  name text not null,
  first text not null,
  hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_key_workspace on api_key (workspace_id);
