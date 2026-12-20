import type { ProfileInput } from '@suba/shared';
import { useFocusEffect } from 'expo-router';
import * as React from 'react';

import { api } from './api';

export type MyProfile = ProfileInput & { id: string; status: string };
type Me = {
  profile: MyProfile | null;
  review: { decision: 'approved' | 'rejected'; reason: string | null } | null;
  kyc: 'passed' | 'failed' | null;
};

export function ageFrom(birthDate: string) {
  return Math.floor((Date.now() - new Date(birthDate).getTime()) / (365.25 * 24 * 3600 * 1000));
}

// The signed-in member's profile, refetched whenever the screen is shown. Pass false for guests to skip the call.
export function useMyProfile(enabled = true) {
  const [data, setData] = React.useState<Me | null>(null);
  const [error, setError] = React.useState(false);
  const load = React.useCallback(() => {
    if (!enabled) return setData(null);
    api<Me>('/profiles/me')
      .then((d) => {
        setData(d);
        setError(false);
      })
      .catch(() => setError(true));
  }, [enabled]);
  useFocusEffect(load);
  return { data, error, reload: load };
}
