import { expect, test } from '@playwright/test';

// nuxt-openai/pages/index.vue
test('nuxt-chat: streams an answer, shows Loading and Stop while busy', async ({ page }) => {
  await page.goto('/nuxt-chat');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('hello there');
  await input.press('Enter');
  await expect(page.getByText('Loading...')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(input).toBeDisabled();
  await expect(page.getByTestId('message-user')).toHaveText('User: hello there');
  await expect(page.getByTestId('message-assistant')).toContainText(
    'AI: You said: "hello there". This answer comes from a scripted mock model',
  );
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0);
  await expect(input).toBeEnabled();
  await input.fill('and again');
  await input.press('Enter');
  await expect(page.getByTestId('message-assistant').nth(1)).toContainText(
    'I can see 2 earlier messages in this conversation.',
  );
});

test('nuxt-chat: Stop ends the stream', async ({ page }) => {
  await page.goto('/nuxt-chat');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('hello there');
  await input.press('Enter');
  await expect(page.getByTestId('message-assistant')).toContainText('You said');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(input).toBeEnabled();
  await expect(page.getByTestId('message-assistant')).not.toContainText('first message of the conversation');
});
