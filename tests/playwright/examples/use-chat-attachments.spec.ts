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

// nuxt-openai/pages/use-chat-attachments: files passed to sendMessage({ text, files })
test('use-chat-attachments: sends images with the message', async ({ page }) => {
  await page.goto('/use-chat-attachments');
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

test('use-chat-attachments: a suggestion chip sends the bundled sample images', async ({ page }) => {
  await page.goto('/use-chat-attachments');
  await page.getByTestId('try-prompt').filter({ hasText: 'Describe these sample images' }).click();
  const user = page.getByTestId('message-user');
  await expect(user).toContainText('user: Describe these sample images');
  await expect(user.locator('img.thumb')).toHaveCount(2);
  await expect(user.locator('img.thumb').first()).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  await expect(page.getByTestId('message-assistant')).toContainText(
    'I received 2 files: sunset.svg (image/svg+xml), mountains.svg (image/svg+xml).',
  );
});
