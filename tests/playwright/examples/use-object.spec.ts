import { expect, test } from '@playwright/test';

// nuxt-openai/pages/use-object
test('use-object: streams 5 notifications, and Clear removes them', async ({ page }) => {
  await page.goto('/use-object');
  await page.getByRole('button', { name: 'Generate notifications' }).click();
  await expect(page.getByRole('button', { name: 'Generate notifications' })).toBeDisabled();
  await expect(page.getByTestId('loading')).toBeVisible();
  const notifications = page.getByTestId('notification');
  await expect(notifications).toHaveCount(5);
  await expect(page.getByTestId('loading')).toHaveCount(0);
  await expect(notifications.first()).toContainText('Ava Thompson');
  await expect(notifications.first()).toContainText('7 minutes ago');
  await expect(notifications.first()).toContainText('Anyone up for a late study session at the library tonight?');
  await expect(notifications.nth(4)).toContainText('35 minutes ago');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(notifications).toHaveCount(0);
});

test('use-object: STOP aborts the stream', async ({ page }) => {
  await page.goto('/use-object');
  await page.getByRole('button', { name: 'Generate notifications' }).click();
  await expect(page.getByTestId('notification').first()).toBeVisible();
  await page.getByRole('button', { name: 'STOP' }).click();
  await expect(page.getByTestId('loading')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Generate notifications' })).toBeEnabled();
  expect(await page.getByTestId('notification').count()).toBeLessThan(5);
});
