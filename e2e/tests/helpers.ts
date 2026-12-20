import { expect, type Browser, type Page } from '@playwright/test';

export const API = 'http://localhost:3000';
const e164 = (local: string) => `+94${local.slice(1)}`;

// Signs in through the real screen; the e2e server hands back the code that would have gone by SMS.
export async function signIn(page: Page, local: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Your mobile number').fill(local);
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('Enter the code')).toBeVisible();
  const { code } = await (await page.request.get(`${API}/e2e/otp/${e164(local)}`)).json();
  await page.getByLabel('Enter the code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

const base = { contactEmail: 'member@example.com', religion: 'buddhist', motherTongue: 'sinhala', maritalStatus: 'never_married', prompts: [], birthDate: '1995-03-01' };

// A signed-in member with an approved, live profile, made through the API to keep the UI tests short.
// With standard, the profile is also listed as an ad.
export async function liveMember(browser: Browser, local: string, profile: Record<string, unknown>, standard = false) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, local);
  const res = await page.request.put(`${API}/api/profiles/me`, { data: { ...base, ...profile }, headers: { origin: 'http://localhost:8081' } });
  expect([200, 201]).toContain(res.status()); // 200 when a retried test meets its own earlier profile
  await page.request.get(`${API}/e2e/live/${e164(local)}`);
  if (standard) await page.request.get(`${API}/e2e/standard/${e164(local)}`);
  return page;
}

export const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();
