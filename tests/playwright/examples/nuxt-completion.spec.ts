import { expect, test } from '@playwright/test';

// nuxt-openai/pages/completion
test('nuxt-completion: streams the completion for the submitted prompt', async ({ page }) => {
  await page.goto('/nuxt-completion');
  await expect(page.getByRole('heading', { name: 'useCompletion Example' })).toBeVisible();
  const input = page.getByPlaceholder('Say something...');
  await input.fill('Why is the sky blue?');
  await input.press('Enter');
  await expect(page.getByTestId('completion')).toHaveText(
    'You asked: "Why is the sky blue?". This completion comes from a scripted mock model, streamed word by word as a UI message stream.',
  );
});
