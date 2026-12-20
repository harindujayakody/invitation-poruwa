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
