import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/reasoning: the reasoning part streams first, then the text part
test('reasoning: renders the reasoning part before the answer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/reasoning');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('Why is the sky blue?');
  await input.press('Enter');

  const user = page.getByTestId('message-user');
  await expect(user).toContainText('User:');
  await expect(user).toContainText('Why is the sky blue?');

  const ai = page.getByTestId('message-assistant');
  await expect(ai.locator('pre.reasoning-part')).toContainText('The user wrote "Why is the sky blue?"');
  await expect(ai.locator('pre.text-part')).toContainText('Here is my answer to "Why is the sky blue?"');
  await expect(input).toBeEnabled();

  // the reasoning part comes before the text part
  const order = await ai.locator('pre').evaluateAll((els) => els.map((el) => el.className));
  expect(order).toEqual(['reasoning-part', 'text-part']);
  expect(errors).toEqual([]);
});

test('reasoning: a suggestion chip sends its prompt without typing', async ({ page }) => {
  await page.goto('/reasoning');
  await page.getByTestId('try-prompt').filter({ hasText: 'How do rainbows form?' }).click();
  await expect(page.getByTestId('message-user')).toContainText('How do rainbows form?');
  const ai = page.getByTestId('message-assistant');
  await expect(ai.locator('pre.reasoning-part')).toContainText('The user wrote "How do rainbows form?"');
  await expect(ai.locator('pre.text-part')).toContainText('Here is my answer to "How do rainbows form?"');
  await expect(page.getByPlaceholder('Say something...')).toBeEnabled();
});
