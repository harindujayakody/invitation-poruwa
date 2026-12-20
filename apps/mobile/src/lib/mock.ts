// shortcut: fictional sample data until the API and R2 photo storage exist; replace with API calls.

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
  managedBy?: string;
};

export const PHOTO_TINTS = [
  ['#fbd3e3', '#a8124f'], // rose
  ['#fde0e6', '#a3283f'], // blush
  ['#ecdcf7', '#6e3596'], // lilac
  ['#fde3d6', '#9c3d1c'], // peach
  ['#f7d6ef', '#8c1f73'], // orchid
  ['#ffe4ec', '#b0234f'], // petal
] as const;

export const ME = {
  name: 'Nethmi',
  fullName: 'Nethmi Perera',
  age: 27,
  city: 'Colombo',
  profession: 'Architect',
  completion: 80,
  verifySteps: { done: 2, total: 3 },
  tint: 0,
};

export const PROFILES: Profile[] = [
  {
    id: 'p1',
    name: 'Kavindu',
    age: 30,
    city: 'Kandy',
    religion: 'Buddhist',
    motherTongue: 'Sinhala',
    heightCm: 175,
    education: 'BSc Engineering, University of Peradeniya',
    profession: 'Civil engineer',
    maritalStatus: 'Never married',
    about:
      'I grew up in Kandy and still love the hills. I work on bridge projects and spend weekends cycling or helping at my father’s tea land.',
    prompts: [
      { q: 'A perfect Sunday is…', a: 'An early ride to Hanthana, then lunch at home with everyone.' },
      { q: 'I value…', a: 'Honesty, patience and a good sense of humour.' },
    ],
    family: 'Father a retired teacher, mother a nurse, one younger sister at university.',
    lookingFor: 'Someone kind and curious, 25–30, happy to live in Kandy or Colombo.',
    badges: ['phone', 'id', 'education'],
    reasons: ['Both Buddhist', 'Similar education', 'Wants to live near Colombo'],
    lastActive: null,
    tint: 3,
    managedBy: 'Father',
  },
  {
    id: 'p2',
    name: 'Ravindu',
    age: 29,
    city: 'Colombo',
    religion: 'Buddhist',
    motherTongue: 'Sinhala',
    heightCm: 178,
    education: 'MBA, University of Colombo',
    profession: 'Product manager',
    maritalStatus: 'Never married',
    about: 'I build banking apps by day and cook way too much rice and curry by night.',
    prompts: [
      { q: 'My friends say I am…', a: 'The one who plans every trip.' },
      { q: 'A perfect Sunday is…', a: 'Galle Face walk, kottu, and a long call with my grandmother.' },
    ],
    family: 'Parents in Maharagama, one older brother married.',
    lookingFor: 'A partner who loves to travel and talk about everything.',
    badges: ['phone', 'id', 'education', 'profession'],
    reasons: ['Lives in Colombo', 'Both love travel', 'Same age range'],
    lastActive: '2h',
    tint: 2,
  },
  {
    id: 'p3',
    name: 'Arjun',
    age: 31,
    city: 'Melbourne',
    abroad: 'Australia',
    religion: 'Hindu',
    motherTongue: 'Tamil',
    heightCm: 172,
    education: 'MSc Data Science, Monash University',
    profession: 'Data scientist',
    maritalStatus: 'Never married',
    about: 'Originally from Jaffna. Moved to Melbourne for work, home every December.',
    prompts: [{ q: 'I value…', a: 'Family time, music and early mornings.' }],
    family: 'Parents in Jaffna, two sisters, both married.',
    lookingFor: 'Someone open to living in Australia for a few years.',
    badges: ['phone', 'id'],
    reasons: ['Similar education', 'Open to relocation'],
    lastActive: '1d',
    tint: 4,
  },
  {
    id: 'p4',
    name: 'Sahan',
    age: 28,
    city: 'Galle',
    religion: 'Buddhist',
    motherTongue: 'Sinhala',
    heightCm: 170,
    education: 'MBBS, University of Ruhuna',
    profession: 'Doctor',
    maritalStatus: 'Never married',
    about: 'Medical officer at Karapitiya. I swim, read history and make terrible puns.',
    prompts: [{ q: 'A perfect Sunday is…', a: 'Unawatuna at sunrise before the crowd arrives.' }],
    family: 'Parents run a small hotel in Galle. One younger brother.',
    lookingFor: 'A calm, ambitious partner who understands shift work.',
    badges: ['phone', 'id', 'education', 'profession'],
    reasons: ['Both Buddhist', 'Fully verified'],
    lastActive: '5h',
    tint: 1,
    managedBy: 'Mother',
  },
  {
    id: 'p5',
    name: 'Imran',
    age: 32,
    city: 'Colombo',
    religion: 'Muslim',
    motherTongue: 'Tamil',
    heightCm: 180,
    education: 'BSc Accounting, CA Sri Lanka',
    profession: 'Chartered accountant',
    maritalStatus: 'Divorced',
    about: 'Quiet, steady and a big cricket fan. I volunteer at a reading programme on weekends.',
    prompts: [{ q: 'I value…', a: 'Respect, faith and keeping promises.' }],
    family: 'Parents in Dehiwala, three siblings.',
    lookingFor: 'Someone who values family and faith.',
    badges: ['phone', 'id', 'profession'],
    reasons: ['Lives in Colombo', 'Profession verified'],
    lastActive: '3d',
    tint: 5,
  },
  {
    id: 'p6',
    name: 'Dilan',
    age: 30,
    city: 'Negombo',
    religion: 'Christian',
    motherTongue: 'Sinhala',
    heightCm: 176,
    education: 'BSc IT, SLIIT',
    profession: 'Software engineer',
    maritalStatus: 'Never married',
    about: 'Church choir on Sundays, football on Saturdays, code the rest of the week.',
    prompts: [{ q: 'My friends say I am…', a: 'Loyal and always on time.' }],
    family: 'Parents in Negombo, one younger sister.',
    lookingFor: 'A partner who loves music and family gatherings.',
    badges: ['phone', 'id'],
    reasons: ['Near Colombo', 'Similar age'],
    lastActive: null,
    tint: 0,
  },
];

export const profileById = (id: string) => PROFILES.find((p) => p.id === id);

export type Interest = { id: string; profileId: string; note: string; when: string };

export const INTERESTS = {
  received: [
    { id: 'i1', profileId: 'p4', note: 'Your Unawatuna sunrise answer made me smile. Would love to talk.', when: '2h' },
    { id: 'i2', profileId: 'p6', note: 'Our families sound very alike. Hope to hear from you.', when: '1d' },
  ] as Interest[],
  sent: [
    { id: 'i3', profileId: 'p2', note: 'I also plan every trip. Maybe we can compare lists?', when: '3h' },
    { id: 'i4', profileId: 'p3', note: 'Melbourne sounds lovely. Happy to chat.', when: '2d' },
  ] as Interest[],
  accepted: [{ id: 'i5', profileId: 'p1', note: '', when: '4d' }] as Interest[],
};

export type Message = { id: string; fromMe: boolean; text: string; time: string };

export const CONVERSATIONS = [
  {
    id: 'c1',
    profileId: 'p1',
    unread: 2,
    messages: [
      { id: 'm1', fromMe: false, text: 'Hi Nethmi, thank you for accepting!', time: '9:12' },
      { id: 'm2', fromMe: true, text: 'Hi Kavindu, nice to meet you here.', time: '9:20' },
      { id: 'm3', fromMe: false, text: 'Do you ever get time to visit Kandy?', time: '9:24' },
      { id: 'm4', fromMe: false, text: 'My parents would love to meet your family over a call first.', time: '9:25' },
    ] as Message[],
  },
];

export const conversationById = (id: string) => CONVERSATIONS.find((c) => c.id === id);
