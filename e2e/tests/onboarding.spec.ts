import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

import { liveMember, signIn, tab } from './helpers';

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

test('guests browse ads with first names only and are asked to sign in to message', async ({ browser, page }) => {
  await liveMember(browser, '0771000003', { displayName: 'Ishara', lastName: 'Wijeratne', gender: 'woman', city: 'Matara', profession: 'Teacher' }, true);
  await page.goto('/');
  await expect(page.getByText('Ishara').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Wijeratne')).toHaveCount(0);
  await page.getByText('Ishara').filter({ visible: true }).first().click();
  await expect(page.getByText('Sign in to see the last name and email.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in to message' }).click();
  await expect(page).toHaveURL(/sign-in/);
});

test('a new member makes a profile and sends it for review', async ({ page }) => {
  await signIn(page, '0771000002');
  await tab(page, 'Profile');
  await page.getByRole('button', { name: 'Start my profile' }).click();

  await page.getByLabel('First name').fill('Nadeesha');
  // Browse's Female/Male switch stays mounted under the form; the form's comes last.
  await page.getByText('Female', { exact: true }).last().click();
  await page.getByLabel('Date of birth').fill('1997-06-15');
  await page.getByLabel('Home town or city').fill('Galle');
  await page.getByLabel('Contact email').fill('nadeesha@example.com');
  await page.getByRole('button', { name: 'Buddhist' }).click();
  await page.getByRole('button', { name: 'Sinhala' }).click();
  await page.getByRole('button', { name: 'Never married' }).click();
  await page.getByRole('button', { name: 'Save profile' }).click();

  await expect(page.getByText('Draft, not visible yet')).toBeVisible();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('Being reviewed')).toBeVisible();

  // Photos: picked, shrunk in the browser, uploaded, then shown back through a signed link.
  await page.getByRole('button', { name: 'Edit profile' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add photo' }).click();
  await (await chooser).setFiles(fileURLToPath(new URL('./fixtures/photo.jpg', import.meta.url)));
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);
});
