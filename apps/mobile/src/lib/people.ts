import type { MatchReason, MessageFlag, PROMPTS, SearchFilters } from '@suba/shared';
import type { TFunction } from 'i18next';
import { useFocusEffect } from 'expo-router';
import * as React from 'react';

import { api, ApiError } from './api';
import type { Badge, Profile } from './mock';

// Another member's profile as the API shows it: an age, never a birth date or phone number.
export type PublicProfile = {
  id: string;
  displayName: string;
  age: number;
  city: string;
  abroadCountry: string | null;
  religion: string;
  motherTongue: string;
  maritalStatus: string;
  education: string | null;
  profession: string | null;
  heightCm: number | null;
  about: string | null;
  prompts: { prompt: (typeof PROMPTS)[number]; answer: string }[];
  badges: Badge[];
  managedByFamily: boolean;
  reasons?: MatchReason[];
};

export type Filters = Omit<SearchFilters, 'offset'>;
export type SavedSearch = { id: string; name: string; filters: Filters };

// The same tile colour for a person every time.
const tintFor = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0);

// Turns an API profile into the shape the existing cards and rows draw, in the member's language.
export function toCard(p: PublicProfile, t: TFunction): Profile {
  return {
    id: p.id,
    name: p.displayName,
    age: p.age,
    city: p.city,
    abroad: p.abroadCountry || undefined,
    religion: t(`setup.religions.${p.religion}`),
    motherTongue: t(`setup.tongues.${p.motherTongue}`),
    maritalStatus: t(`setup.marital.${p.maritalStatus}`),
    heightCm: p.heightCm ?? undefined,
    education: p.education ?? '',
    profession: p.profession ?? '',
    about: p.about ?? '',
    prompts: p.prompts.map((x) => ({ q: t(`setup.prompts.${x.prompt}`), a: x.answer })),
    family: '',
    lookingFor: '',
    badges: p.badges,
    reasons: (p.reasons ?? []).map((r) => t(`matches.reasons.${r}`)),
    tint: tintFor(p.id),
    managedBy: p.managedByFamily ? t('detail.aFamilyMember') : undefined,
  };
}

export function toQuery(f: Filters & { offset?: number }) {
  const params = Object.entries(f)
    .filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : String(v))}`);
  return params.length ? `?${params.join('&')}` : '';
}

// GET an API path whenever the screen is shown. `error` is the API's error code, like 'profile_not_live'.
export function useApi<T>(path: string | null) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const latest = React.useRef(path);
  const load = React.useCallback(() => {
    latest.current = path;
    if (!path) return;
    // Only the newest request may set state, so a slow older search can't overwrite a newer one.
    api<T>(path)
      .then((d) => {
        if (latest.current !== path) return;
        setData(d);
        setError(null);
      })
      .catch((e) => latest.current === path && setError(e instanceof ApiError ? e.code : 'request_failed'));
  }, [path]);
  useFocusEffect(load);
  return { data, error, reload: load };
}

export type InterestItem = { id: string; note: string | null; createdAt: string; profile: PublicProfile; conversationId: string | null };
export type Inboxes = { received: InterestItem[]; sent: InterestItem[]; accepted: InterestItem[] };
export type Connection =
  | { state: 'none' | 'sent' }
  | { state: 'received'; interestId: string }
  | { state: 'connected'; conversationId: string };
export type ChatMessage = { id: string; body: string; createdAt: string; mine: boolean; flags: MessageFlag[] };
export type ChatSummary = {
  id: string;
  profile: PublicProfile;
  last: { body: string; createdAt: string; mine: boolean } | null;
  unread: number;
};
export type Thread = { id: string; profile: PublicProfile | null; messages: ChatMessage[] };
export type Counts = { interests: number; messages: number };

// A time for today, a date otherwise, in the member's language.
export function shortTime(iso: string, lang: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

export type Billing = { plan: 'free' | 'gold' | 'platinum'; endsAt: string | null; features: string[]; webPayments: boolean };
