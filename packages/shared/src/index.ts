import { z } from 'zod';

// E.164 phone number: Sri Lankan (+94) or overseas.
export const phoneNumber = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Use the full number with country code, like +94771234567');

export const otpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');

export const ROLES = ['member', 'family_manager', 'moderator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

// Turns a local Sri Lankan number (0771234567 or 771234567) into +94771234567; leaves +-prefixed numbers alone.
export function toE164(input: string): string {
  const digits = input.replace(/[\s-]/g, '');
  if (digits.startsWith('+')) return digits;
  if (/^0?7\d{8}$/.test(digits)) return `+94${digits.replace(/^0/, '')}`;
  return digits;
}
