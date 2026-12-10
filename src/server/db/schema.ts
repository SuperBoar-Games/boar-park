// Introspected from the live database with drizzle-kit pull on 2026-12-09; changed only through migrations since.
// Column modes only change the TypeScript types, never the SQL, so ids are plain numbers and
// timestamps are Dates.
import { sql } from 'drizzle-orm';
import {
    bigint,
    bigserial,
    boolean,
    check,
    foreignKey,
    index,
    integer,
    pgTable,
    primaryKey,
    serial,
    text,
    timestamp,
    unique,
    uniqueIndex,
    varchar,
} from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { mode: 'date' });
const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const USER_STATUSES = ['pending', 'active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const users = pgTable(
    'users',
    {
        id: serial().primaryKey(),
        username: varchar({ length: 32 }).notNull(),
        email: varchar({ length: 255 }).notNull(),
        passwordHash: varchar('password_hash', { length: 255 }),
        isVerified: boolean('is_verified').default(false).notNull(),
        status: varchar({ length: 16 }).$type<UserStatus>().default('pending').notNull(),
        createdAt: ts('created_at').defaultNow().notNull(),
        updatedAt: ts('updated_at').defaultNow().notNull(),
        // Unused: every assignment lives in user_game_roles. Kept until the cleanup migration.
        roleId: integer('role_id'),
    },
    (t) => [
        index('idx_users_role_id').using('btree', t.roleId.asc().nullsLast().op('int4_ops')),
        foreignKey({ columns: [t.roleId], foreignColumns: [systemRoles.id], name: 'users_role_id_fkey' }).onDelete('set null'),
        unique('users_email_key').on(t.email),
        unique('users_username_key').on(t.username),
    ],
);

export const sessions = pgTable(
    'sessions',
    {
        // SHA-256 of the cookie token, so a database leak can't be replayed as a login
        id: text().primaryKey(),
        userId: integer('user_id').notNull(),
        // Set while an admin is acting as `userId`; the admin's own identity
        impersonatorId: integer('impersonator_id'),
        userAgent: text('user_agent'),
        createdAt: tstz('created_at').defaultNow().notNull(),
        lastSeenAt: tstz('last_seen_at').defaultNow().notNull(),
        expiresAt: tstz('expires_at').notNull(),
    },
    (t) => [
        index('idx_sessions_user_id').on(t.userId),
        index('idx_sessions_expires_at').on(t.expiresAt),
        foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: 'sessions_user_id_fkey' }).onDelete('cascade'),
        foreignKey({ columns: [t.impersonatorId], foreignColumns: [users.id], name: 'sessions_impersonator_id_fkey' }).onDelete('cascade'),
    ],
);

export const passwordResets = pgTable(
    'password_resets',
    {
        id: serial().primaryKey(),
        userId: integer('user_id').notNull(),
        token: varchar({ length: 255 }).notNull(),
        expiresAt: ts('expires_at').notNull(),
        used: boolean().default(false).notNull(),
        createdAt: ts('created_at').defaultNow().notNull(),
    },
    (t) => [
        foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: 'password_resets_user_id_fkey' }).onDelete('cascade'),
        unique('password_resets_token_key').on(t.token),
    ],
);

export const systemRoles = pgTable(
    'system_roles',
    {
        id: serial().primaryKey(),
        name: varchar({ length: 50 }).notNull(),
        description: text(),
        createdAt: ts('created_at').default(sql`CURRENT_TIMESTAMP`),
        updatedAt: ts('updated_at').default(sql`CURRENT_TIMESTAMP`),
    },
    (t) => [unique('system_roles_name_key').on(t.name)],
);

export const permissions = pgTable(
    'permissions',
    {
        id: serial().primaryKey(),
        name: varchar({ length: 100 }).notNull(),
        description: text(),
        createdAt: ts('created_at').default(sql`CURRENT_TIMESTAMP`),
    },
    (t) => [unique('permissions_name_key').on(t.name)],
);

export const rolePermissions = pgTable(
    'role_permissions',
    {
        id: serial().primaryKey(),
        roleId: integer('role_id').notNull(),
        permissionId: integer('permission_id').notNull(),
        createdAt: ts('created_at').default(sql`CURRENT_TIMESTAMP`),
    },
    (t) => [
        index('idx_role_permissions_permission_id').using('btree', t.permissionId.asc().nullsLast().op('int4_ops')),
        index('idx_role_permissions_role_id').using('btree', t.roleId.asc().nullsLast().op('int4_ops')),
        foreignKey({ columns: [t.permissionId], foreignColumns: [permissions.id], name: 'role_permissions_permission_id_fkey' }).onDelete('cascade'),
        foreignKey({ columns: [t.roleId], foreignColumns: [systemRoles.id], name: 'role_permissions_role_id_fkey' }).onDelete('cascade'),
        unique('role_permissions_role_id_permission_id_key').on(t.roleId, t.permissionId),
    ],
);

// A role assignment. gameId null = global (for example admin); otherwise it applies to that game only.
export const userGameRoles = pgTable(
    'user_game_roles',
    {
        id: serial().primaryKey(),
        userId: integer('user_id').notNull(),
        gameId: integer('game_id'),
        roleId: integer('role_id').notNull(),
    },
    (t) => [
        foreignKey({ columns: [t.gameId], foreignColumns: [games.id], name: 'user_game_roles_game_id_fkey' }).onDelete('cascade'),
        foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: 'user_game_roles_user_id_fkey' }).onDelete('cascade'),
        unique('user_game_roles_user_id_game_id_role_id_key').on(t.userId, t.roleId, t.gameId),
    ],
);

export const games = pgTable(
    'games',
    {
        id: bigserial({ mode: 'number' }).primaryKey(),
        name: varchar({ length: 255 }).notNull(),
        slug: varchar({ length: 255 }).notNull(),
        type: varchar({ length: 50 }).notNull(),
        lastUpdateDt: tstz('last_update_dt').default(sql`CURRENT_TIMESTAMP`),
        lastUpdateUser: varchar('last_update_user', { length: 255 }).default('admin'),
    },
    (t) => [
        unique('games_name_key').on(t.name),
        unique('games_slug_key').on(t.slug),
        check('games_type_check', sql`(type)::text = ANY (ARRAY[('CARDS'::character varying)::text, ('BOARDS'::character varying)::text])`),
    ],
);

export const heroes = pgTable(
    'heroes',
    {
        id: bigserial({ mode: 'number' }).primaryKey(),
        name: varchar({ length: 255 }).notNull(),
        industry: varchar({ length: 50 }).notNull(),
        gameId: bigint('game_id', { mode: 'number' }).notNull(),
        lastUpdateDt: tstz('last_update_dt').default(sql`CURRENT_TIMESTAMP`),
        lastUpdateUser: varchar('last_update_user', { length: 255 }).default('admin'),
    },
    (t) => [
        index('idx_heroes_game_id').using('btree', t.gameId.asc().nullsLast().op('int8_ops')),
        foreignKey({ columns: [t.gameId], foreignColumns: [games.id], name: 'heroes_game_id_fkey' }).onDelete('cascade'),
        unique('heroes_game_id_name_key').on(t.name, t.gameId),
    ],
);

export const movies = pgTable(
    'movies',
    {
        id: bigserial({ mode: 'number' }).primaryKey(),
        heroId: bigint('hero_id', { mode: 'number' }).notNull(),
        title: varchar({ length: 255 }).notNull(),
        needReview: boolean('need_review').default(false),
        lastUpdateDt: tstz('last_update_dt').default(sql`CURRENT_TIMESTAMP`),
        lastUpdateUser: varchar('last_update_user', { length: 255 }).default('admin'),
        locked: boolean().default(false).notNull(),
        filesLocked: boolean('files_locked').default(false),
    },
    (t) => [
        index('idx_movies_hero_id').using('btree', t.heroId.asc().nullsLast().op('int8_ops')),
        uniqueIndex('idx_movies_hero_title').using('btree', t.heroId.asc().nullsLast().op('int8_ops'), t.title.asc().nullsLast().op('int8_ops')),
        foreignKey({ columns: [t.heroId], foreignColumns: [heroes.id], name: 'movies_hero_id_fkey' }).onDelete('cascade'),
    ],
);

export const CARD_TYPES = ['HERO', 'VILLAIN', 'SR1', 'SR2', 'WC'] as const;

export const cards = pgTable(
    'cards',
    {
        id: bigserial({ mode: 'number' }).primaryKey(),
        movieId: bigint('movie_id', { mode: 'number' }),
        heroId: bigint('hero_id', { mode: 'number' }).notNull(),
        name: varchar({ length: 255 }).notNull(),
        type: varchar({ length: 20 }).$type<(typeof CARD_TYPES)[number]>().notNull(),
        callSign: text('call_sign'),
        abilityText: text('ability_text').notNull(),
        abilityText2: text('ability_text2'),
        needReview: boolean('need_review').default(false),
        lastUpdateDt: tstz('last_update_dt').default(sql`CURRENT_TIMESTAMP`),
        lastUpdateUser: varchar('last_update_user', { length: 255 }).default('admin'),
    },
    (t) => [
        uniqueIndex('idx_cards_hero_movie_name').using(
            'btree',
            t.heroId.asc().nullsLast().op('int8_ops'),
            t.movieId.asc().nullsLast().op('int8_ops'),
            t.name.asc().nullsLast().op('int8_ops'),
        ),
        foreignKey({ columns: [t.heroId], foreignColumns: [heroes.id], name: 'cards_hero_id_fkey' }).onDelete('cascade'),
        foreignKey({ columns: [t.movieId], foreignColumns: [movies.id], name: 'cards_movie_id_fkey' }).onDelete('cascade'),
        check(
            'cards_type_check',
            sql`(type)::text = ANY (ARRAY[('HERO'::character varying)::text, ('VILLAIN'::character varying)::text, ('SR1'::character varying)::text, ('SR2'::character varying)::text, ('WC'::character varying)::text])`,
        ),
    ],
);

export const tags = pgTable(
    'tags',
    {
        id: bigserial({ mode: 'number' }).primaryKey(),
        name: varchar({ length: 255 }).notNull(),
    },
    (t) => [unique('tags_name_key').on(t.name)],
);

export const cardTags = pgTable(
    'card_tags',
    {
        cardId: bigint('card_id', { mode: 'number' }).notNull(),
        tagId: bigint('tag_id', { mode: 'number' }).notNull(),
    },
    (t) => [
        index('idx_card_tags_card_id').using('btree', t.cardId.asc().nullsLast().op('int8_ops')),
        index('idx_card_tags_tag_id').using('btree', t.tagId.asc().nullsLast().op('int8_ops')),
        foreignKey({ columns: [t.cardId], foreignColumns: [cards.id], name: 'card_tags_card_id_fkey' }).onDelete('cascade'),
        foreignKey({ columns: [t.tagId], foreignColumns: [tags.id], name: 'card_tags_tag_id_fkey' }).onDelete('cascade'),
        primaryKey({ columns: [t.tagId, t.cardId], name: 'card_tags_pkey' }),
    ],
);

export const cardFiles = pgTable(
    'card_files',
    {
        id: serial().primaryKey(),
        cardId: integer('card_id'),
        fileType: integer('file_type').notNull(),
        filename: text().notNull(),
        originalName: text('original_name').notNull(),
        mimeType: text('mime_type'),
        sizeBytes: integer('size_bytes'),
        uploadedBy: text('uploaded_by').notNull(),
        uploadedAt: ts('uploaded_at').defaultNow(),
    },
    (t) => [
        index('idx_card_files_card_id').using('btree', t.cardId.asc().nullsLast().op('int4_ops')),
        foreignKey({ columns: [t.cardId], foreignColumns: [cards.id], name: 'card_files_card_id_fkey' }).onDelete('cascade'),
        unique('card_files_card_id_file_type_key').on(t.fileType, t.cardId),
        check('card_files_file_type_check', sql`file_type = ANY (ARRAY[1, 2, 3])`),
    ],
);

export const notifications = pgTable(
    'notifications',
    {
        id: serial().primaryKey(),
        userId: integer('user_id'),
        title: text().notNull(),
        body: text().notNull(),
        url: text(),
        isRead: boolean('is_read').default(false),
        createdAt: ts('created_at').defaultNow(),
    },
    (t) => [
        index('notifications_user_id_created_at_idx').using(
            'btree',
            t.userId.asc().nullsLast().op('int4_ops'),
            t.createdAt.desc().nullsFirst().op('timestamp_ops'),
        ),
        index('notifications_user_id_is_read_idx').using('btree', t.userId.asc().nullsLast().op('bool_ops'), t.isRead.asc().nullsLast().op('int4_ops')),
        foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: 'notifications_user_id_fkey' }).onDelete('cascade'),
    ],
);

export const pushSubscriptions = pgTable(
    'push_subscriptions',
    {
        id: serial().primaryKey(),
        userId: integer('user_id'),
        endpoint: text().notNull(),
        p256dh: text('p256dh').notNull(),
        auth: text().notNull(),
        createdAt: ts('created_at').defaultNow(),
    },
    (t) => [
        index('push_subscriptions_user_id_idx').using('btree', t.userId.asc().nullsLast().op('int4_ops')),
        foreignKey({ columns: [t.userId], foreignColumns: [users.id], name: 'push_subscriptions_user_id_fkey' }).onDelete('cascade'),
        unique('push_subscriptions_endpoint_key').on(t.endpoint),
    ],
);
