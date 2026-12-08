import { expect, test } from '@playwright/test';

// sveltekit-openai/src/routes/completion: autocompletion while typing, Tab accepts it
test('completion: suggests a continuation and Tab accepts it', async ({ page }) => {
  await page.goto('/completion');
  const textarea = page.getByPlaceholder('Start typing to generate autocompletions...');
  await textarea.pressSequentially('The capital of France is');
  await expect(page.getByTestId('suggestion')).toHaveText('The capital of France is Paris.');
  await textarea.press('Tab');
  await expect(textarea).toHaveValue('The capital of France is Paris.');
  // accepting it asks for the next completion
  await expect(page.getByTestId('suggestion')).toContainText(
    'The capital of France is Paris. and so the scripted mock model continues your sentence.',
  );
});
