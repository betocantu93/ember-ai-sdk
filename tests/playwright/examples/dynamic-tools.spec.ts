import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/dynamic-tools: a dynamic tool (rendered as JSON), and a static tool that
// fails while the chat has two or fewer assistant messages (as upstream), then succeeds
test('dynamic-tools: renders dynamic and static tool parts', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/dynamic-tools');
  const input = page.getByPlaceholder('Say something...');
  const assistant = page.getByTestId('message-assistant');

  await input.fill('Where am I?');
  await input.press('Enter');
  const first = assistant.nth(0);
  await expect(first).toContainText('assistant:');
  const dynamic = first.getByTestId('dynamic-tool');
  await expect(dynamic).toContainText('"type": "dynamic-tool"');
  await expect(dynamic).toContainText('"toolName": "currentLocation"');
  await expect(dynamic).toContainText('"state": "output-available"');
  await expect(first).toContainText(/You are in (New York|London|Paris)\./);
  // the second step starts with a separator
  await expect(first.locator('hr')).toHaveCount(1);
  await expect(input).toBeEnabled();

  // the static tool throws for the first requests
  await input.fill('What is the weather in Berlin?');
  await input.press('Enter');
  const second = assistant.nth(1);
  await expect(second).toContainText('Error: could not get weather information');
  await expect(second).toContainText('Sorry, I could not get the weather information.');
  await expect(input).toBeEnabled();

  await input.fill('What is the weather in Berlin?');
  await input.press('Enter');
  const third = assistant.nth(2);
  await expect(third).toContainText('Getting weather information for Berlin...');
  await expect(third).toContainText(/Weather in Berlin: (sunny|cloudy|rainy|snowy|windy)/, { timeout: 15_000 });
  await expect(third).toContainText(/The weather is (sunny|cloudy|rainy|snowy|windy)\./);
  expect(errors).toEqual([]);
});
