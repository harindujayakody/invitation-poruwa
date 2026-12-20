import { z } from 'zod';

// E.164 phone number: Sri Lankan (+94) or overseas.
export const phoneNumber = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Use the full number with country code, like +94771234567');

export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');

export const ROLES = ['member', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

// Turns a local Sri Lankan number (0771234567 or 771234567) into +94771234567; leaves +-prefixed numbers alone.
export function toE164(input: string): string {
  const digits = input.replace(/[\s-]/g, '');
  if (digits.startsWith('+')) return digits;
  if (/^0?7\d{8}$/.test(digits)) return `+94${digits.replace(/^0/, '')}`;
  return digits;
}

export const GENDERS = ['woman', 'man'] as const;
export const MARITAL_STATUSES = ['never_married', 'divorced', 'widowed', 'separated'] as const;
export const RELIGIONS = ['buddhist', 'hindu', 'christian', 'catholic', 'muslim', 'other', 'none'] as const;
export const MOTHER_TONGUES = ['sinhala', 'tamil', 'english', 'other'] as const;
export const PROFILE_STATUSES = ['draft', 'in_review', 'live', 'paused', 'closed', 'suspended'] as const;
// Popular Sri Lankan castes. Optional, and shown on an ad only when its owner chooses.
// A profile has up to MAX_PHOTOS photos, each a JPEG of at most MAX_PHOTO_BYTES.
export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 2_000_000;

export const CASTES = [
  'govigama',
  'karava',
  'salagama',
  'durava',
  'bathgama',
  'wahumpura',
  'navandanna',
  'hena',
  'berava',
  'vellalar',
  'karaiyar',
  'other',
] as const;
export const PROMPTS = ['perfect_sunday', 'i_value', 'family_is', 'looking_for', 'fun_fact'] as const;

// Members must be 18+; the ID check confirms this later.
const adultBirthDate = z.iso.date().refine((d) => {
  const age = (Date.now() - new Date(d).getTime()) / (365.25 * 24 * 3600 * 1000);
  return age >= 18 && age < 100;
}, 'Members must be 18 or older');

export const profileInput = z.object({
  // First name: everyone sees it. The last name is for signed-in members only.
  displayName: z.string().trim().min(2).max(40),
  lastName: z.string().trim().max(40).nullish(),
  gender: z.enum(GENDERS),
  birthDate: adultBirthDate,
  city: z.string().trim().min(2).max(60),
  abroadCountry: z.string().trim().max(60).nullish(),
  religion: z.enum(RELIGIONS),
  motherTongue: z.enum(MOTHER_TONGUES),
  maritalStatus: z.enum(MARITAL_STATUSES),
  education: z.string().trim().max(120).nullish(),
  profession: z.string().trim().max(80).nullish(),
  heightCm: z.number().int().min(120).max(230).nullish(),
  about: z.string().trim().max(1000).nullish(),
  // Shown to signed-in members on the ad, so they can write directly.
  contactEmail: z.string().trim().toLowerCase().email().max(120),
  caste: z.enum(CASTES).nullish(),
  showCaste: z.boolean().default(false),
  prompts: z
    .array(z.object({ prompt: z.enum(PROMPTS), answer: z.string().trim().min(1).max(300) }))
    .max(5)
    .refine((p) => new Set(p.map((x) => x.prompt)).size === p.length, 'Each prompt once')
    .default([]),
});
export type ProfileInput = z.infer<typeof profileInput>;


// Search filters, sent as query parameters. Lists are comma-separated.
const list = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.enum(values)).max(values.length)).optional();
export const searchFilters = z.object({
  gender: z.enum(GENDERS).optional(),
  q: z.string().trim().max(60).optional(),
  ageMin: z.coerce.number().int().min(18).max(99).optional(),
  ageMax: z.coerce.number().int().min(18).max(99).optional(),
  religion: list(RELIGIONS),
  motherTongue: list(MOTHER_TONGUES),
  maritalStatus: list(MARITAL_STATUSES),
  // Matches only ads whose owners chose to show their caste.
  caste: list(CASTES),
  city: z.string().trim().max(60).optional(),
  abroad: z.enum(['yes', 'no']).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});
export type SearchFilters = z.infer<typeof searchFilters>;

export const savedSearchInput = z.object({
  name: z.string().trim().min(1).max(40),
  filters: searchFilters.omit({ offset: true }),
});

export const startChatInput = z.object({ profileId: z.string().min(1).max(64) });
// Photos are shown in a chat only once both sides share them.
export const shareInput = z.object({ photos: z.boolean() });
export const pushTokenInput = z.object({
  token: z.string().trim().min(10).max(200),
  platform: z.enum(['ios', 'android']),
});
export const messageInput = z.object({ body: z.string().trim().min(1).max(2000) });

export const REPORT_REASONS = ['fake', 'scam', 'harassment', 'inappropriate', 'already_married', 'other'] as const;
export const reportInput = z.object({
  profileId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
  block: z.boolean().optional(),
});

export const MESSAGE_FLAGS = ['phone', 'off_app', 'link', 'money'] as const;
export type MessageFlag = (typeof MESSAGE_FLAGS)[number];

// What scammers use to move people off the app or ask for money. The app shows a warning; nothing is blocked.
export function scamFlags(text: string): MessageFlag[] {
  const t = text.toLowerCase();
  const flags: MessageFlag[] = [];
  if (/(\+|\b)\d[\d\s-]{8,}\d\b/.test(t)) flags.push('phone');
  if (/whats\s?app|viber|telegram|\bimo\b|signal app|instagram|facebook|\bfb\b/.test(t)) flags.push('off_app');
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|lk|net|org|io|me|ly)\b/.test(t)) flags.push('link');
  if (/\b(money|bank|account number|transfer|western union|bitcoin|crypto|invest|loan|gift ?card|customs|fee|lkr|usd)\b|rs\.?\s?\d|\$\s?\d|මුදල්|බැංකු|ණය/.test(t)) flags.push('money');
  return flags;
}

export const PLANS = ['free', 'standard', 'premium'] as const;
export type Plan = (typeof PLANS)[number];
export const PAID_PLANS = ['standard', 'premium'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

// New people a member can start a chat with in 24 hours. Premium is "unlimited"; the cap only stops spam.
export const CHATS_PER_DAY: Record<Plan, number> = { free: 5, standard: 25, premium: 200 };
// Posting an ad needs a paid plan; Premium ads are featured first.
export const canPost = (plan: Plan) => plan !== 'free';

// Monthly web prices in LKR, paid ahead through PayHere; nothing renews by itself.
export const WEB_PRICES_LKR: Record<PaidPlan, number> = { standard: 500, premium: 999 };
export const checkoutInput = z.object({
  plan: z.enum(PAID_PLANS),
  email: z.string().trim().email().max(120),
});

// Bump when the terms or privacy policy change in a way members must accept again.
// 2: caste, suggestions, analytics and notifications.
export const CONSENT_VERSION = 2;
export const consentInput = z.object({ version: z.literal(CONSENT_VERSION) });
