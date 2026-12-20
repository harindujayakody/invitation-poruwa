import { expect, test } from '@playwright/test';

import { liveMember } from './helpers';

test('a member messages an ad, they chat, and the advertiser reports and blocks them', async ({ browser }) => {
  const kasun = await liveMember(browser, '0772000001', { displayName: 'Kasun', gender: 'man', city: 'Kandy' });
  const amaya = await liveMember(browser, '0772000002', { displayName: 'Amaya', gender: 'woman', city: 'Colombo', profession: 'Doctor', contactEmail: 'amaya@example.com' }, true);

  // Kasun finds Amaya's ad, sees her email, and messages her.
  await kasun.goto('/');
  await kasun.getByLabel('Name, profession or city').fill('Amaya');
  await kasun.getByText('Amaya').filter({ visible: true }).first().click();
  await expect(kasun.getByText('amaya@example.com')).toBeVisible();
  await kasun.getByRole('button', { name: 'Message' }).click();
  await kasun.getByRole('button', { name: 'My photos' }).click();
  await expect(kasun.getByText('Waiting for Amaya to share photos.')).toBeVisible();
  await kasun.getByLabel('Write a message').fill('Hello Amaya, I saw your proposal.');
  await kasun.getByRole('button', { name: 'Send' }).click();

  // Amaya gets it, shares photos back, and replies.
  await amaya.goto('/messages');
  await amaya.getByText('Kasun').filter({ visible: true }).first().click();
  await expect(amaya.getByText('Hello Amaya, I saw your proposal.').filter({ visible: true }).first()).toBeVisible();
  await amaya.getByRole('button', { name: 'My photos' }).click();
  await expect(amaya.getByText('Photos are open to both of you.')).toBeVisible();

  // Then she reports and blocks him from the chat; her ad disappears for him.
  await amaya.getByRole('button', { name: 'Report' }).click();
  await amaya.getByRole('button', { name: 'Harassment or threats' }).click();
  await amaya.getByRole('button', { name: 'Send report' }).click();
  await kasun.goto('/');
  await kasun.getByLabel('Name, profession or city').fill('Amaya');
  await expect(kasun.getByText('Amaya').filter({ visible: true })).toHaveCount(0);
});
