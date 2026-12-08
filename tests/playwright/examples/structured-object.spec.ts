import { expect, test } from '@playwright/test';

// sveltekit-openai/src/routes/structured-object
test('structured-object: streams 3 notifications for the theme', async ({ page }) => {
  await page.goto('/structured-object');
  const textarea = page.getByPlaceholder('Think of a theme to generate three notifications...');
  await textarea.fill('a surprise party');
  await textarea.press('Enter');
  await expect(textarea).toHaveValue('');
  await expect(page.getByTestId('user-message')).toHaveText('Me: a surprise party');
  const notifications = page.getByTestId('notification');
  await expect(notifications).toHaveCount(3);
  await expect(notifications.nth(2)).toHaveText(
    'Sofia Martinez: Quick question about a surprise party, do you have a minute?',
  );
  await expect(page.getByRole('button', { name: 'Send message' })).toBeEnabled();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(notifications).toHaveCount(0);
});
