// PRD section 12, as far as Milestone 2 needs it. Versions, API keys, variants, sending
// domains, jobs and deliveries come with their own milestones.
import type { MergeGroup } from '@mail/core/workspace';
import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema.ts';

export * from './auth-schema.ts';

const at = (name: string) => timestamp(name, { withTimezone: true });

export const workspace = pgTable('workspace', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** In addresses. Unique over all accounts. */
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  status: text('status').notNull().default('active'),
  /** The data this workspace's app can send, offered in the builder. PRD section 12 names no place for it. */
  mergeFields: jsonb('merge_fields').$type<MergeGroup[]>().notNull().default([]),
  /** Who made it. It counts towards that account's limit, whoever owns it now. */
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: at('created_at').notNull().defaultNow(),
});

const inWorkspace = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspace.id, { onDelete: 'cascade' });

export const ROLES = ['owner', 'editor'] as const;
export type Role = (typeof ROLES)[number];

export const member = pgTable(
  'member',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: inWorkspace(),
    /** Who was added, in lower case. */
    email: text('email').notNull(),
    /** Empty until that person, having confirmed this address, next uses the app. */
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ROLES }).notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (table) => [
    unique('member_once').on(table.workspaceId, table.email),
    unique('member_user_once').on(table.workspaceId, table.userId),
    index('member_user').on(table.userId),
    check('member_role', sql`${table.role} in ('owner', 'editor')`),
  ],
);

export const designSystem = pgTable('design_system', {
  workspaceId: inWorkspace().primaryKey(),
  /** A complete design system, or what differs from the plain one. Read through `changeDesignSystem`. */
  values: jsonb('values').$type<Record<string, unknown>>().notNull(),
  updatedAt: at('updated_at').notNull().defaultNow(),
});

export const template = pgTable(
  'template',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: inWorkspace(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (table) => [unique('template_slug').on(table.workspaceId, table.slug)],
);

export const templateDraft = pgTable('template_draft', {
  templateId: uuid('template_id')
    .primaryKey()
    .references(() => template.id, { onDelete: 'cascade' }),
  design: jsonb('design').notNull(),
  sample: jsonb('sample').$type<Record<string, unknown>>().notNull(),
  editedBy: text('edited_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: at('updated_at').notNull().defaultNow(),
});

/** Images of a workspace. They are uploaded from Milestone 3; only reading them exists yet. */
export const asset = pgTable(
  'asset',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: inWorkspace(),
    url: text('url').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    alt: text('alt').notNull().default(''),
    createdAt: at('created_at').notNull().defaultNow(),
  },
  (table) => [index('asset_workspace').on(table.workspaceId)],
);
