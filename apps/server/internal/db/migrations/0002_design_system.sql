-- Milestone 3: editing a design system, its block styles, saved sections and pictures.

-- Goes up with every save, so that a save made from an older one is refused.
alter table design_system add column revision bigint not null default 1;

-- A workspace's saved settings for a block, in the order they were saved. `settings` is the
-- whole style as the renderer checked it.
create table variant (
  workspace_id uuid not null references workspace (id) on delete cascade,
  position integer not null,
  block text not null,
  name text not null,
  settings jsonb not null,
  primary key (workspace_id, block, name)
);

-- A group of blocks saved to be inserted again.
create table section (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspace (id) on delete cascade,
  name text not null,
  node jsonb not null,
  fields jsonb not null,
  sample jsonb not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

-- An uploaded picture. Its file is in the image storage under its id, and its address is
-- made from where the app is, so none is stored.
alter table asset add column name text not null default '';
alter table asset add column bytes integer not null default 0;
alter table asset alter column url drop not null;
