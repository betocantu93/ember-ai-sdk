import { expect, test } from '@playwright/test';

// port of ai-e2e-next chat/human-in-the-loop: tools without `execute` wait for the user's Yes/No
// (addToolOutput + sendMessage), the server runs them on Yes; tools with `execute` just run
test.describe('human-in-the-loop', () => {
  test('asks for confirmation and runs the tool on Yes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/human-in-the-loop');
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the weather in Berlin?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    const confirmation = ai.getByTestId('confirmation');
    await expect(confirmation).toContainText('Run getWeatherInformation with args:');
    await expect(confirmation).toContainText('"city": "Berlin"');
    // the input is disabled while a confirmation is pending
    await expect(input).toBeDisabled();

    await confirmation.getByRole('button', { name: 'Yes' }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(ai.getByTestId('tool-call')).toContainText(/called\s+getWeatherInformation/);
    await expect(ai.getByTestId('tool-call')).toContainText(/"The weather in Berlin is (sunny|cloudy|rainy|snowy)\."/);
    await expect(ai).toContainText(/The weather in Berlin is (sunny|cloudy|rainy|snowy)\. \(confirmed by you before the tool ran\)/);
    await expect(input).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('reports a denial on No', async ({ page }) => {
    await page.goto('/human-in-the-loop');
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the weather in Paris?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    await ai.getByTestId('confirmation').getByRole('button', { name: 'No' }).click();
    await expect(ai.getByTestId('tool-call')).toContainText('"Error: User denied access to tool execution"');
    await expect(ai).toContainText('You denied access to the weather tool');
  });

  test('runs tools with an execute function without confirmation', async ({ page }) => {
    await page.goto('/human-in-the-loop');
    const input = page.getByPlaceholder('Say something...');
    await input.fill('What is the time in Tokyo?');
    await input.press('Enter');

    const ai = page.getByTestId('message-assistant');
    await expect(ai.getByTestId('tool-call')).toContainText(/called\s+getLocalTime/);
    await expect(ai).toContainText('The local time is 10am.');
    await expect(ai.getByTestId('confirmation')).toHaveCount(0);
  });
});
