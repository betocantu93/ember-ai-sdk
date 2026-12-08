import { expect, test } from '@playwright/test';

// nuxt-openai/pages/use-chat-throttle: useChat({ throttle: 50 })
test('use-chat-throttle: streams the full answer with throttled updates', async ({ page }) => {
  await page.goto('/use-chat-throttle');
  const input = page.getByPlaceholder('Say something...');
  // empty input is ignored
  await input.press('Enter');
  await expect(page.getByTestId('message-user')).toHaveCount(0);

  // count the distinct texts the assistant message is rendered with
  await page.evaluate(() => {
    const seen = new Set<string>();
    (window as unknown as { seen: Set<string> }).seen = seen;
    new MutationObserver(() => {
      const el = document.querySelector('[data-testid=message-assistant]');
      if (el) seen.add(el.textContent ?? '');
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });

  await input.fill('hello');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  await expect(page.getByTestId('message-user')).toHaveText('User: hello');
  await expect(page.getByTestId('message-assistant')).toContainText(
    'This is the first message of the conversation.',
  );
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0);
  await expect(input).toBeEnabled();
  const renders = await page.evaluate(() => (window as unknown as { seen: Set<string> }).seen.size);
  expect(renders).toBeGreaterThan(1);
});
