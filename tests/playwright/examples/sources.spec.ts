import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/sources: a provider-executed web search tool part, source-url parts
// (title, or the hostname when there is none) and the answer
test('sources: renders the web search call, its sources and the answer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/sources');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('ember resources');
  await input.press('Enter');

  const ai = page.getByTestId('message-assistant');
  await expect(ai).toContainText('AI:');
  await expect(ai.getByTestId('web-search')).toContainText('"query": "ember resources"');
  await expect(ai.getByTestId('web-search')).toContainText('DONE - 3 results');
  expect(await ai.getByTestId('web-search').textContent()).toBe('{\n  "query": "ember resources"\n}\n\nDONE - 3 results');

  const sources = ai.getByTestId('source');
  await expect(sources).toHaveCount(3);
  await expect(sources.nth(0)).toHaveText('[Chatbot - AI SDK UI]');
  await expect(sources.nth(0).locator('a')).toHaveAttribute('href', 'https://ai-sdk.dev/docs/ai-sdk-ui/chatbot');
  await expect(sources.nth(0).locator('a')).toHaveAttribute('target', '_blank');
  await expect(sources.nth(1)).toHaveText('[Ember.js Guides]');
  // no title: the hostname
  await expect(sources.nth(2)).toHaveText('[developer.mozilla.org]');

  await expect(ai).toContainText('I searched the web for "ember resources" and found 3 results.');
  await expect(input).toBeEnabled();
  expect(errors).toEqual([]);
});
