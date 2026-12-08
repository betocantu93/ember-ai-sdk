import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/persistence: /persistence creates a chat and redirects to
// /persistence/:id; the route saves the messages on finish and the page loads them by id
test('persistence: keeps the chat across a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/persistence');
  await expect(page).toHaveURL(/\/persistence\/[A-Za-z0-9_-]+$/);
  const chatUrl = page.url();

  const input = page.getByPlaceholder('Say something...');
  await input.fill('Remember the number 42');
  await input.press('Enter');
  const ai = page.getByTestId('message-assistant');
  await expect(ai.nth(0)).toHaveText(/AI:\s+You said: "Remember the number 42"\. This is message 1 of this chat/);
  await expect(input).toBeEnabled();

  // the chat is stored (localStorage in the static build) and loaded again by id
  await page.reload();
  await expect(page).toHaveURL(chatUrl);
  await expect(page.getByTestId('message-user')).toHaveText(/User:\s+Remember the number 42/);
  await expect(ai.nth(0)).toContainText('This is message 1 of this chat');

  await input.fill('What was the number?');
  await input.press('Enter');
  await expect(ai.nth(1)).toContainText('This is message 2 of this chat');
  await expect(input).toBeEnabled();

  // both turns are stored (the saved assistant messages have id "" like upstream's, since the
  // route passes no generateMessageId; the list still renders both)
  await page.reload();
  await expect(page.getByTestId('message-user')).toHaveCount(2);
  await expect(ai).toHaveCount(2);
  await expect(ai.nth(1)).toContainText('This is message 2 of this chat');

  // a new chat starts empty
  await page.goto('/persistence');
  await expect(page).not.toHaveURL(chatUrl);
  await expect(page.getByPlaceholder('Say something...')).toBeEnabled();
  await expect(page.getByTestId('message-user')).toHaveCount(0);
  expect(errors).toEqual([]);
});
