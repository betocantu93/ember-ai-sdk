import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/tool-approval: the agent's `toolApproval` approves San Francisco,
// denies New York by policy and asks the user for other cities (addToolApprovalResponse, then
// sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses)
test.describe('tool-approval', () => {
  test('asks for approval and fetches the weather when approved', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/tool-approval');
    await expect(page.getByRole('heading', { name: 'Tool Approval Test' })).toBeVisible();
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the weather in Berlin?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    await expect(ai).toContainText('AI:');
    await expect(ai).toContainText('Can I retrieve the weather for Berlin?');
    await ai.getByRole('button', { name: 'Approve' }).click();

    await expect(ai).toContainText(/Weather tool execution for\s+Berlin\s+was\s+approved\./);
    await expect(ai).toContainText(/Weather in Berlin: (sunny|cloudy|rainy|windy)/, { timeout: 15_000 });
    await expect(ai).toContainText(/The weather in Berlin is (sunny|cloudy|rainy|windy) \(72°F\)\./);
    await expect(input).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('reports a denial', async ({ page }) => {
    await page.goto('/tool-approval');
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the weather in Paris?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    await ai.getByRole('button', { name: 'Deny' }).click();
    await expect(ai).toContainText(/Weather tool execution for\s+Paris\s+was\s+denied\./);
    await expect(ai).toContainText('The weather tool execution for Paris was not approved.');
  });

  test('approves and denies automatically by policy', async ({ page }) => {
    await page.goto('/tool-approval');
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the weather in San Francisco and New York?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    await expect(ai).toContainText(/Weather tool execution for\s+New York\s+was automatically\s+denied\. Reason: blocked by policy/);
    await expect(ai).toContainText(/Weather tool execution for\s+San Francisco\s+was automatically\s+approved\./);
    await expect(ai).toContainText(/Weather in San Francisco: (sunny|cloudy|rainy|windy)/, { timeout: 15_000 });
    await expect(ai).toContainText(/The weather in San Francisco is (sunny|cloudy|rainy|windy) \(72°F\)\./);
    await expect(ai).toContainText('The weather tool execution for New York was not approved (blocked by policy).');
    await expect(ai.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  });
});

test('tool-approval: mixes automatic and user approvals in one answer', async ({ page }) => {
  await page.goto('/tool-approval');
  const input = page.getByPlaceholder('Say something...');
  await input.fill('What is the weather in San Francisco, Berlin and New York?');
  await input.press('Enter');

  const ai = page.getByTestId('message-assistant');
  await expect(ai).toContainText('Can I retrieve the weather for Berlin?');
  await ai.getByRole('button', { name: 'Approve' }).click();
  await expect(ai).toContainText(/Weather tool execution for\s+Berlin\s+was\s+approved\./);
  await expect(ai).toContainText(/The weather in San Francisco is \w+ \(72°F\)\. The weather in Berlin is \w+ \(72°F\)\./, { timeout: 15_000 });
  await expect(ai).toContainText('The weather tool execution for New York was not approved (blocked by policy).');
});

test('tool-approval: a suggestion chip runs an automatically approved call', async ({ page }) => {
  await page.goto('/tool-approval');
  await page.getByTestId('try-prompt').filter({ hasText: /^What is the weather in San Francisco\?$/ }).click();
  const ai = page.getByTestId('message-assistant');
  await expect(ai).toContainText(/Weather tool execution for\s+San Francisco\s+was automatically\s+approved\./);
  await expect(ai).toContainText(/The weather in San Francisco is (sunny|cloudy|rainy|windy) \(72°F\)\./, { timeout: 15_000 });
});
