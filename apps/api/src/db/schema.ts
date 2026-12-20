import { CASTES, GENDERS, MARITAL_STATUSES, MOTHER_TONGUES, PAID_PLANS, PROFILE_STATUSES, PROMPTS, RELIGIONS, REPORT_REASONS } from '@suba/shared';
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
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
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
    // Shown to signed-in members on the ad. Older profiles may not have one yet.
    contactEmail: text('contact_email'),
    // Only signed-in members see the last name.
    lastName: text('last_name'),
    caste: text('caste', { enum: CASTES }),
    showCaste: boolean('show_caste').notNull().default(false),
    // Example ads, marked Sample on the site, that nobody can message. Removed with the samples job.
    sample: boolean('sample').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('profile_user_unique').on(t.userId)],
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

// Profile photos, stored privately in R2 under `key`. Shown only to the owner, moderators,
// and a chat partner once both sides share.
export const profilePhoto = pgTable(
  'profile_photo',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('profile_photo_profile_idx').on(t.profileId)],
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
    decision: text('decision', { enum: ['approved', 'rejected', 'suspended'] }).notNull(),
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


// Ads a signed-in member opened, one row a day per ad. Feeds suggestions.
export const adView = pgTable(
  'ad_view',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.profileId, t.day] }), index('ad_view_profile_idx').on(t.profileId, t.day)],
);

// A member's recent searches (the newest 20 are kept). Feeds suggestions.
export const searchHistory = pgTable(
  'search_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    filters: jsonb('filters').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('search_history_user_idx').on(t.userId, t.createdAt)],
);

// Ads suggested to a member. An ad is suggested to the same member only once.
export const suggestion = pgTable(
  'suggestion',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.profileId] }), index('suggestion_day_idx').on(t.userId, t.day)],
);

// Expo push tokens for a member's phones.
export const pushToken = pgTable(
  'push_token',
  {
    token: text('token').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    platform: text('platform', { enum: ['ios', 'android'] }).notNull(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('push_token_user_idx').on(t.userId)],
);

// Opened when both sides accept. profileA sorts before profileB, so a pair has one conversation.
export const conversation = pgTable(
  'conversation',
  {
    id: text('id').primaryKey(),
    profileA: text('profile_a')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    profileB: text('profile_b')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    // Who wrote first; counts against their daily limit of new chats.
    startedBy: text('started_by').references(() => profile.id, { onDelete: 'set null' }),
    // Each side's choice to share photos; they're shown only when both have shared.
    aSharesPhotos: boolean('a_shares_photos').notNull().default(false),
    bSharesPhotos: boolean('b_shares_photos').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('conversation_pair_unique').on(t.profileA, t.profileB),
    index('conversation_b_idx').on(t.profileB),
    index('conversation_started_idx').on(t.startedBy, t.createdAt),
  ],
);

export const message = pgTable(
  'message',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    senderProfileId: text('sender_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).notNull().defaultNow(),
    readAt: timestamp('read_at'),
  },
  (t) => [index('message_conversation_idx').on(t.conversationId, t.createdAt)],
);

// A block hides the two profiles from each other everywhere, whoever made it.
export const block = pgTable(
  'block',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index('block_blocked_idx').on(t.blockedId)],
);

// A member's report about another profile, for moderators.
export const report = pgTable(
  'report',
  {
    id: text('id').primaryKey(),
    reporterProfileId: text('reporter_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    reason: text('reason', { enum: REPORT_REASONS }).notNull(),
    details: text('details'),
    status: text('status', { enum: ['open', 'dismissed', 'actioned'] }).notNull().default('open'),
    moderatorId: text('moderator_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at'),
  },
  (t) => [index('report_status_idx').on(t.status, t.createdAt), index('report_profile_idx').on(t.profileId)],
);

// Paid time on a plan. Web payments buy a fixed period; a member's plan is the best one still running.
export const subscription = pgTable(
  'subscription',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    plan: text('plan', { enum: PAID_PLANS }).notNull(),
    source: text('source', { enum: ['payhere', 'play'] }).notNull(),
    // The payment's id at the provider, so a repeated notice can't add time twice.
    externalId: text('external_id').notNull(),
    startsAt: timestamp('starts_at').notNull(),
    endsAt: timestamp('ends_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('subscription_external_unique').on(t.source, t.externalId), index('subscription_user_idx').on(t.userId, t.endsAt)],
);

// A web checkout started with PayHere, waiting for its payment notice.
export const paymentOrder = pgTable('payment_order', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  plan: text('plan', { enum: PAID_PLANS }).notNull(),
  months: integer('months').notNull(),
  amount: integer('amount').notNull(),
  status: text('status', { enum: ['pending', 'paid', 'failed'] }).notNull().default('pending'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  paidAt: timestamp('paid_at'),
});


// A member's agreement to the terms and privacy policy (PDPA consent for religion and other sensitive fields).
export const consent = pgTable('consent', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  acceptedAt: timestamp('accepted_at').notNull().defaultNow(),
});
