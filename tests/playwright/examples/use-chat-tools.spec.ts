import { expect, test } from '@playwright/test';

// nuxt-openai/pages/use-chat-tools: server tool, client tool with confirmation, auto-executed client tool.
// Like upstream, the page sets no `sendAutomaticallyWhen`: client tool outputs go to the server
// with the next message.
test('use-chat-tools: server-side weather tool', async ({ page }) => {
  await page.goto('/use-chat-tools');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('what is the weather in Berlin');
  await input.press('Enter');
  const assistant = page.getByTestId('message-assistant');
  await expect(assistant).toContainText('Getting weather information for Berlin...');
  await expect(assistant).toContainText(/Weather in Berlin:\s+(sunny|cloudy|rainy|snowy|windy)/);
  await expect(assistant).toContainText(/The weather is (sunny|cloudy|rainy|snowy|windy)\./);
});

test('use-chat-tools: confirmation, then the client-side location tool', async ({ page }) => {
  await page.goto('/use-chat-tools');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('where am i');
  await input.press('Enter');
  const assistant = page.getByTestId('message-assistant');
  await expect(assistant).toContainText('Can I get your location?');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(assistant).toContainText('Location access allowed: Yes, confirmed.');
  await expect(page.getByRole('button', { name: 'Yes' })).toHaveCount(0);

  // the next message sends the confirmation; the model calls getLocation, which runs on the client
  await input.fill('go ahead');
  await input.press('Enter');
  await expect(assistant.nth(1)).toContainText('Getting location...');
  await expect(assistant.nth(1)).toContainText(/Location:\s+(New York|Los Angeles|Chicago|San Francisco)/);

  await input.fill('so?');
  await input.press('Enter');
  await expect(assistant.nth(2)).toContainText(/You are in (New York|Los Angeles|Chicago|San Francisco)\./);
});

test('use-chat-tools: denying the confirmation', async ({ page }) => {
  await page.goto('/use-chat-tools');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('where am i');
  await input.press('Enter');
  await page.getByRole('button', { name: 'No' }).click();
  const assistant = page.getByTestId('message-assistant');
  await expect(assistant).toContainText('Location access allowed: No, denied');
  await input.fill('ok');
  await input.press('Enter');
  await expect(assistant.nth(1)).toContainText('Okay, I will not look up your location.');
});
