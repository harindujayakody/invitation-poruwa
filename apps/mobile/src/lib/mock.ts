// The card shape the rows, cards and profile page draw; built from the API by toCard in lib/people.

export type Badge = 'phone' | 'id' | 'education' | 'profession';

export type Profile = {
  id: string;
  name: string;
  age: number;
  city: string;
  abroad?: string;
  religion: string;
  motherTongue: string;
  heightCm?: number;
  education: string;
  profession: string;
  maritalStatus: string;
  about: string;
  prompts: { q: string; a: string }[];
  family: string;
  lookingFor: string;
  badges: Badge[];
  reasons: string[];
  lastActive?: string | null; // null = active now; not tracked for real profiles yet
  tint: number; // index into PHOTO_TINTS for the locked-photo tile
  featured?: boolean;
  sample?: boolean;
  caste?: string;
};

export const PHOTO_TINTS = [
  ['#fbd3e3', '#a8124f'], // rose
  ['#fde0e6', '#a3283f'], // blush
  ['#ecdcf7', '#6e3596'], // lilac
  ['#fde3d6', '#9c3d1c'], // peach
  ['#f7d6ef', '#8c1f73'], // orchid
  ['#ffe4ec', '#b0234f'], // petal
] as const;

// The same six tints, deep and muted for dark mode, in the same order.
export const PHOTO_TINTS_DARK = [
  ['#3d1527', '#f4a3c4'], // rose
  ['#3a1a20', '#f2a7b5'], // blush
  ['#2c1d3a', '#cfaaf0'], // lilac
  ['#3a2018', '#f5b394'], // peach
  ['#361a32', '#eaa2dc'], // orchid
  ['#3d1822', '#f7a8bf'], // petal
] as const;
