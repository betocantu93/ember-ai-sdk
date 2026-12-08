import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/data-ui-parts: the weather tool writes a data-weather part (loading,
// then success, same id: updated in place), onData sees each one, onFinish sets the finish reason
test('data-ui-parts: streams data parts that update in place', async ({ page }) => {
  const errors: string[] = [];
  const dataLogs: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.text().startsWith('dataPart')) dataLogs.push(message.text());
  });
  await page.goto('/data-ui-parts');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('What is the weather in Berlin?');
  await input.press('Enter');

  const ai = page.getByTestId('message-assistant');
  const weather = ai.getByTestId('data-weather');
  await expect(weather).toHaveText(/Getting weather for\s+Berlin\.\.\./);
  await expect(weather).toHaveText(/Weather in\s+Berlin:\s+sunny/);
  // one part, updated in place
  await expect(weather).toHaveCount(1);
  await expect(ai).toContainText('The weather in Berlin is sunny.');
  await expect(page.getByTestId('finish-reason')).toHaveText('Finish reason: stop');
  await expect(input).toBeEnabled();

  expect(dataLogs.length).toBe(2);
  expect(dataLogs[0]).toContain('"status": "loading"');
  expect(dataLogs[1]).toContain('"status": "success"');
  expect(errors).toEqual([]);
});
