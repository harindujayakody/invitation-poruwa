import type { CASTES, MARITAL_STATUSES, MOTHER_TONGUES, PROMPTS, RELIGIONS } from '@suba/shared';
import { eq, like } from 'drizzle-orm';

import type { Db } from './db';
import { profile, profilePrompt, user } from './db/schema';

// 30 made-up example ads (15 women, 15 men) so a new site isn't empty. Every one is marked Sample in the app,
// gets no verified badges, and can't be messaged. Their accounts use @sample.suba.lk emails and no phone.
type Row = [
  first: string,
  last: string,
  birthYear: number,
  city: string,
  religion: (typeof RELIGIONS)[number],
  tongue: (typeof MOTHER_TONGUES)[number],
  profession: string,
  education: string,
  caste: (typeof CASTES)[number] | null,
  about: string,
];
const WOMEN: Row[] = [
  ['Nimali', 'Perera', 1996, 'Kandy', 'buddhist', 'sinhala', 'Teacher', 'BA, University of Peradeniya', 'govigama', 'I teach English to grade 10 and love long walks around the lake.'],
  ['Tharushi', 'Fernando', 1997, 'Negombo', 'catholic', 'sinhala', 'Pharmacist', 'BPharm, University of Colombo', 'karava', 'Close to my family, fond of baking and Sunday church choir.'],
  ['Sanduni', 'Jayasinghe', 1995, 'Colombo', 'buddhist', 'sinhala', 'Software engineer', 'BSc, University of Moratuwa', null, 'Building apps by day, learning the violin by night.'],
  ['Hiruni', 'Wickramasinghe', 1998, 'Galle', 'buddhist', 'sinhala', 'Accountant', 'CIMA', 'salagama', 'Calm, organised and happiest by the sea.'],
  ['Dilini', 'Bandara', 1994, 'Kurunegala', 'buddhist', 'sinhala', 'Doctor', 'MBBS, University of Kelaniya', 'govigama', 'Working at the base hospital; I value kindness above all.'],
  ['Kavindya', 'Senanayake', 1999, 'Matara', 'buddhist', 'sinhala', 'Graphic designer', 'Diploma in Design', null, 'Colours, coffee and a good novel make my day.'],
  ['Ishara', 'Rajapaksha', 1993, 'Anuradhapura', 'buddhist', 'sinhala', 'Bank officer', 'BCom, University of Sri Jayewardenepura', 'wahumpura', 'Simple, honest, and looking for the same.'],
  ['Malsha', 'Gunawardena', 1996, 'Gampaha', 'buddhist', 'sinhala', 'Nurse', 'Diploma in Nursing', 'durava', 'Caring is my job and my nature.'],
  ['Piumi', 'Herath', 1997, 'Badulla', 'buddhist', 'sinhala', 'Lecturer', 'MSc, University of Peradeniya', null, 'Hill-country girl who loves tea estates and research.'],
  ['Shehani', 'de Silva', 1995, 'Moratuwa', 'christian', 'english', 'Marketing executive', 'BBA, NSBM', null, 'Outgoing, family-first, and a weekend beach person.'],
  ['Nadeesha', 'Karunaratne', 1992, 'Ratnapura', 'buddhist', 'sinhala', 'Lawyer', 'LLB, Sri Lanka Law College', 'govigama', 'Practising in Ratnapura courts; I enjoy debates and dosa.'],
  ['Thilini', 'Dissanayake', 1998, 'Polonnaruwa', 'buddhist', 'sinhala', 'Civil engineer', 'BSc Eng, University of Ruhuna', 'bathgama', 'I like building things that last, relationships included.'],
  ['Ayesha', 'Rahman', 1996, 'Kalmunai', 'muslim', 'tamil', 'Dentist', 'BDS, University of Peradeniya', null, 'Warm, cheerful and close to my parents.'],
  ['Priyanka', 'Sivakumar', 1995, 'Jaffna', 'hindu', 'tamil', 'Architect', 'BSc Arch, University of Moratuwa', 'vellalar', 'Temple festivals, design and Jaffna mangoes.'],
  ['Rachel', 'Fernando', 1997, 'Chilaw', 'catholic', 'english', 'Air hostess', 'Diploma in Aviation', 'karava', 'I have seen the world and want to come home to someone kind.'],
];
const MEN: Row[] = [
  ['Kasun', 'Perera', 1993, 'Colombo', 'buddhist', 'sinhala', 'Software engineer', 'BSc, University of Moratuwa', 'govigama', 'Tech lead who cooks a good Sunday rice and curry.'],
  ['Chamara', 'Silva', 1992, 'Kandy', 'buddhist', 'sinhala', 'Doctor', 'MBBS, University of Peradeniya', null, 'Registrar in medicine; cricket fan and early riser.'],
  ['Dinesh', 'Jayawardena', 1994, 'Gampaha', 'buddhist', 'sinhala', 'Business owner', 'BBA, University of Kelaniya', 'govigama', 'Running the family hardware business and growing it.'],
  ['Sahan', 'Weerasinghe', 1995, 'Galle', 'buddhist', 'sinhala', 'Civil engineer', 'BSc Eng, University of Ruhuna', 'salagama', 'Weekend surfer, weekday bridge builder.'],
  ['Ruwan', 'Abeysekara', 1991, 'Kurunegala', 'buddhist', 'sinhala', 'Bank manager', 'MBA, PIM', 'govigama', 'Steady, caring and fond of village life.'],
  ['Lahiru', 'Gamage', 1996, 'Matara', 'buddhist', 'sinhala', 'Teacher', 'BEd, Open University', 'durava', 'I teach maths and coach the school cricket team.'],
  ['Nuwan', 'Ranasinghe', 1993, 'Negombo', 'catholic', 'sinhala', 'Chef', 'Diploma in Culinary Arts', 'karava', 'Head chef at a hotel; I will cook for you.'],
  ['Tharindu', 'Wijesinghe', 1994, 'Kegalle', 'buddhist', 'sinhala', 'Pharmacist', 'BPharm, University of Colombo', null, 'Quiet, thoughtful and a big reader.'],
  ['Isuru', 'Madushanka', 1997, 'Hambantota', 'buddhist', 'sinhala', 'Police officer', 'BA, University of Ruhuna', 'navandanna', 'Disciplined and loyal, with a soft side for animals.'],
  ['Pasindu', 'Rathnayake', 1996, 'Badulla', 'buddhist', 'sinhala', 'Agricultural officer', 'BSc Agri, University of Peradeniya', 'govigama', 'Hill-country roots, tea estate childhood.'],
  ['Harsha', 'Kumara', 1990, 'Anuradhapura', 'buddhist', 'sinhala', 'Engineer, abroad', 'BSc Eng, University of Moratuwa', null, 'Working in Melbourne, coming home to settle down.'],
  ['Supun', 'Liyanage', 1995, 'Panadura', 'buddhist', 'sinhala', 'Accountant', 'ACCA', 'durava', 'Numbers at work, music at home.'],
  ['Arjun', 'Ramanathan', 1994, 'Jaffna', 'hindu', 'tamil', 'Lecturer', 'PhD, University of Jaffna', 'vellalar', 'Physics lecturer who loves carnatic music.'],
  ['Fazil', 'Mohamed', 1993, 'Kandy', 'muslim', 'tamil', 'Businessman', 'BBA, University of Colombo', null, 'Gem trade family; honest and hardworking.'],
  ['Shane', 'Perera', 1996, 'Moratuwa', 'christian', 'english', 'Architect', 'BSc Arch, University of Moratuwa', null, 'Designing homes, hoping to build one.'],
];
const PROMPT_ANSWERS: [(typeof PROMPTS)[number], string][] = [
  ['perfect_sunday', 'Temple or church in the morning, lunch with family, a walk in the evening.'],
  ['i_value', 'Honesty, patience and respect for both families.'],
  ['looking_for', 'Someone kind and steady who wants to build a calm home.'],
];
const MARITAL: (typeof MARITAL_STATUSES)[number][] = ['never_married', 'never_married', 'never_married', 'never_married', 'divorced'];
const EMAIL_DOMAIN = 'sample.suba.lk';

export async function addSamples(db: Db) {
  await removeSamples(db);
  const rows = [...WOMEN.map((r) => ['woman', r] as const), ...MEN.map((r) => ['man', r] as const)];
  for (const [i, [gender, [first, last, year, city, religion, tongue, job, edu, caste, about]]] of rows.entries()) {
    const userId = `sample-${i + 1}`;
    const id = `sample-profile-${i + 1}`;
    await db.insert(user).values({ id: userId, name: `${first} ${last}`, email: `${userId}@${EMAIL_DOMAIN}` });
    await db.insert(profile).values({
      id,
      userId,
      status: 'live',
      sample: true,
      displayName: first,
      lastName: last,
      gender,
      birthDate: `${year}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      city,
      religion,
      motherTongue: tongue,
      maritalStatus: MARITAL[i % MARITAL.length],
      profession: job,
      education: edu,
      heightCm: gender === 'woman' ? 152 + (i % 12) : 165 + (i % 15),
      about,
      caste,
      showCaste: caste !== null && i % 3 !== 0,
    });
    await db.insert(profilePrompt).values(PROMPT_ANSWERS.slice(0, 1 + (i % 3)).map(([prompt, answer]) => ({ profileId: id, prompt, answer })));
  }
  return rows.length;
}

// Deleting the accounts removes their profiles, prompts, views and chats with them.
export async function removeSamples(db: Db) {
  const gone = await db.delete(user).where(like(user.email, `%@${EMAIL_DOMAIN}`)).returning({ id: user.id });
  return gone.length;
}

export const sampleCount = async (db: Db) => (await db.select({ id: profile.id }).from(profile).where(eq(profile.sample, true))).length;
