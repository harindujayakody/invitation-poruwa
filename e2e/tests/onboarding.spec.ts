import { expect, test } from '@playwright/test';

import { signIn, tab } from './helpers';

test('legal pages open without signing in', async ({ page }) => {
  await page.goto('/legal/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
  await page.getByText('Terms of use').click();
  await expect(page).toHaveURL(/legal\/terms/);
});

test('sign-in needs agreement to the terms', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Your mobile number').fill('0771000001');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByText('Tick the box to agree first.')).toBeVisible();
});

test('a new member makes a profile and sends it for review', async ({ page }) => {
  await signIn(page, '0771000002');
  await tab(page, 'Profile');
  await page.getByRole('button', { name: 'Start my profile' }).click();

  await page.getByLabel('First name').fill('Nadeesha');
  await page.getByText('Woman', { exact: true }).click();
  await page.getByLabel('Date of birth').fill('1997-06-15');
  await page.getByLabel('Home town or city').fill('Galle');
  await page.getByRole('button', { name: 'Buddhist' }).click();
  await page.getByRole('button', { name: 'Sinhala' }).click();
  await page.getByRole('button', { name: 'Never married' }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();

  await expect(page.getByText('Draft, not visible yet')).toBeVisible();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Being reviewed')).toBeVisible();
});
