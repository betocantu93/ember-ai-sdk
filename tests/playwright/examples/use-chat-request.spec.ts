import { expect, test } from '@playwright/test';

// nuxt-openai/pages/use-chat-request: prepareSendMessagesRequest sends only the last message
test('use-chat-request: only the last message reaches the server', async ({ page }) => {
  await page.goto('/use-chat-request');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('first');
  await input.press('Enter');
  await expect(page.getByTestId('message-assistant')).toContainText('The server received 1 message: "first".');
  await input.fill('second');
  await input.press('Enter');
  await expect(page.getByTestId('message-assistant').nth(1)).toContainText(
    'The server received 1 message: "second".',
  );
  await expect(page.getByTestId('message-user').nth(1)).toHaveAttribute('data-message-id', /^msgc-\w{16}$/);
});
