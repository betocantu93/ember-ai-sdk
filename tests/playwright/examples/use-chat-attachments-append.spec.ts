import { expect, test } from '@playwright/test';

// a 1x1 PNG
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const files = [
  { name: 'cat.png', mimeType: 'image/png', buffer: png },
  { name: 'dog.png', mimeType: 'image/png', buffer: png },
];

// nuxt-openai/pages/use-chat-attachments-append: files converted with convertFileListToFileUIParts and sent as parts
test('use-chat-attachments-append: sends images with the message', async ({ page }) => {
  await page.goto('/use-chat-attachments-append');
  await page.locator('input[type=file]').setInputFiles(files);
  await expect(page.locator('form img.thumb')).toHaveCount(2);
  const input = page.getByPlaceholder('Say something...');
  await input.fill('what is in these pictures?');
  await input.press('Enter');
  await expect(page.locator('form img.thumb')).toHaveCount(0);
  await expect(page.locator('input[type=file]')).toHaveValue('');
  const user = page.getByTestId('message-user');
  await expect(user).toContainText('user: what is in these pictures?');
  await expect(user.locator('img.thumb')).toHaveCount(2);
  await expect(user.locator('img.thumb').first()).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(page.getByTestId('message-assistant')).toContainText(
    'assistant: I received 2 files: cat.png (image/png), dog.png (image/png). You wrote: "what is in these pictures?".',
  );
});

test('use-chat-attachments-append: clears the text input after sending', async ({ page }) => {
  await page.goto('/use-chat-attachments-append');
  await page.locator('input[type=file]').setInputFiles(files.slice(0, 1));
  const input = page.getByPlaceholder('Say something...');
  await input.fill('describe it');
  await input.press('Enter');
  await expect(input).toHaveValue('');
  await expect(page.getByTestId('message-assistant')).toContainText('I received 1 file: cat.png (image/png).');
});
