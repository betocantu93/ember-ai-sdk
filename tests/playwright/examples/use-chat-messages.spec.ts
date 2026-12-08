import { expect, test } from '@playwright/test';

// nuxt-openai/pages/use-chat-messages: initial messages and a custom id generator
test('use-chat-messages: renders the initial messages and sends them as history', async ({ page }) => {
  await page.goto('/use-chat-messages');
  await expect(page.getByTestId('message-user').first()).toHaveText('user: Greetings.');
  await expect(page.getByTestId('message-assistant').first()).toHaveText('assistant: Hello.');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('how are you?');
  await input.press('Enter');
  const user = page.getByTestId('message-user').nth(1);
  await expect(user).toHaveText('user: how are you?');
  await expect(user).toHaveAttribute('data-message-id', /^msgc-\w{16}$/);
  await expect(page.getByTestId('message-assistant').nth(1)).toContainText(
    'I can see 2 earlier messages in this conversation.',
  );
});
