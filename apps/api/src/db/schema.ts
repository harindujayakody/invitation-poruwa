import { GENDERS, MARITAL_STATUSES, MATCH_REASONS, MOTHER_TONGUES, PROFILE_STATUSES, PROMPTS, RELIGIONS } from '@suba/shared';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

// better-auth's core tables, plus the phone-number plugin's columns and our role.
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  phoneNumber: text('phone_number').unique(),
  phoneNumberVerified: boolean('phone_number_verified'),
  role: text('role', { enum: ['member', 'family_manager', 'moderator', 'admin'] }).notNull().default('member'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const profile = pgTable(
  'profile',
  {
    id: text('id').primaryKey(),
    // The person the profile is about. Null until they confirm a profile a family member made.
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    subjectPhone: text('subject_phone').notNull(),
    confirmedAt: timestamp('confirmed_at'),
    status: text('status', { enum: PROFILE_STATUSES }).notNull().default('draft'),
    displayName: text('display_name').notNull(),
    gender: text('gender', { enum: GENDERS }).notNull(),
    birthDate: date('birth_date').notNull(),
    city: text('city').notNull(),
    abroadCountry: text('abroad_country'),
    religion: text('religion', { enum: RELIGIONS }).notNull(),
    motherTongue: text('mother_tongue', { enum: MOTHER_TONGUES }).notNull(),
    maritalStatus: text('marital_status', { enum: MARITAL_STATUSES }).notNull(),
    education: text('education'),
    profession: text('profession'),
    heightCm: integer('height_cm'),
    about: text('about'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('profile_user_unique').on(t.userId),
    // One profile per phone number, whoever made it.
    uniqueIndex('profile_subject_phone_unique').on(t.subjectPhone),
    index('profile_created_by_idx').on(t.createdBy),
  ],
);

export const profilePrompt = pgTable(
  'profile_prompt',
  {
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    prompt: text('prompt', { enum: PROMPTS }).notNull(),
    answer: text('answer').notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.prompt] })],
);

// Result of an ID + selfie check by the KYC provider. Never the ID images themselves.
export const kycCheck = pgTable(
  'kyc_check',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    reference: text('reference').notNull(),
    result: text('result', { enum: ['passed', 'failed'] }).notNull(),
    checkedAt: timestamp('checked_at').notNull().defaultNow(),
  },
  (t) => [index('kyc_check_user_idx').on(t.userId)],
);

// Every moderator decision on a profile, kept as the audit trail.
export const moderationItem = pgTable(
  'moderation_item',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    moderatorId: text('moderator_id')
      .notNull()
      .references(() => user.id),
    decision: text('decision', { enum: ['approved', 'rejected'] }).notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('moderation_item_profile_idx').on(t.profileId)],
);

// A member's saved search filters, to run again later.
export const savedSearch = pgTable(
  'saved_search',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    filters: jsonb('filters').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('saved_search_user_idx').on(t.userId)],
);

// Suggestions written by the nightly job: who, for whom, on which Sri Lanka date, and why.
export const dailyMatch = pgTable(
  'daily_match',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    score: integer('score').notNull(),
    reasons: text('reasons', { enum: MATCH_REASONS }).array().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.profileId] })],
);
