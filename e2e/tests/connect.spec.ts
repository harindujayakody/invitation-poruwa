import { expect, test } from '@playwright/test';

import { liveMember, tab } from './helpers';

test('two members connect, chat, and one reports and blocks the other', async ({ browser }) => {
  const kasun = await liveMember(browser, '0772000001', { displayName: 'Kasun', gender: 'man', city: 'Kandy' });
  const amaya = await liveMember(browser, '0772000002', { displayName: 'Amaya', gender: 'woman', city: 'Colombo', profession: 'Doctor' });

  // Kasun finds Amaya and sends an interest.
  await kasun.goto('/search');
  await kasun.getByLabel('Name, profession or city').fill('Amaya');
  await kasun.getByText('Amaya').filter({ visible: true }).first().click();
  await kasun.getByRole('button', { name: 'Send interest' }).click();
  await expect(kasun.getByText('Interest sent')).toBeVisible();

  // Amaya accepts it and writes first.
  await amaya.goto('/');
  await tab(amaya, 'Interests');
  await amaya.getByRole('button', { name: /^Accept/ }).filter({ visible: true }).first().click();
  await amaya.goto('/messages');
  await amaya.getByText('Kasun').filter({ visible: true }).first().click();
  await amaya.getByLabel('Write a message').fill('Hello Kasun, nice to meet you.');
  await amaya.getByRole('button', { name: 'Send' }).click();

  // Kasun gets it.
  await kasun.goto('/messages');
  await kasun.getByText('Amaya').filter({ visible: true }).first().click();
  await expect(kasun.getByText('Hello Kasun, nice to meet you.').filter({ visible: true }).first()).toBeVisible();

  // Amaya reports and blocks Kasun; he disappears from her search.
  await amaya.goto('/search');
  await amaya.getByLabel('Name, profession or city').fill('Kasun');
  await amaya.getByText('Kasun').filter({ visible: true }).first().click();
  await amaya.getByRole('button', { name: 'Report profile' }).click();
  await amaya.getByRole('button', { name: 'Harassment or threats' }).click();
  await amaya.getByRole('button', { name: 'Send report' }).click();
  await amaya.goto('/search');
  await amaya.getByLabel('Name, profession or city').fill('Kasun');
  await expect(amaya.getByText('Kasun').filter({ visible: true })).toHaveCount(0);
});
