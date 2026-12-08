import { expect, test, type Page } from '@playwright/test';

// port of ai-e2e-next chat/resume: the route tees the SSE stream into a resumable-stream registry
// (in memory, mirrored to localStorage in the static build), and /resume/:id calls
// chat.resumeStream(), which GETs /api/chat/resume/:id/stream (replay + follow, 204 when done)

const DONE = 'twenty-nine, thirty. Done.';

async function send(page: Page, text: string) {
  const input = page.getByPlaceholder('Say something...');
  await input.fill(text);
  await input.press('Enter');
}

test.describe('resume', () => {
  test('a second tab resumes the stream while it is generated', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/resume');
    const link = page.getByTestId('chat-link');
    await expect(link).toHaveText(/Chat Id: [A-Za-z0-9]{32}/);
    const id = (await link.textContent())!.replace('Chat Id:', '').trim();
    await expect(page.getByTestId('status')).toHaveText('Status: ready');

    await send(page, 'Count for me');
    const ai = page.getByTestId('message-assistant');
    await expect(ai).toContainText('Counting to thirty');
    await expect(page.getByTestId('status')).toHaveText('Status: streaming');

    // open the chat by id in a new tab while the first one is still streaming
    const [second] = await Promise.all([context.waitForEvent('page'), link.click()]);
    second.on('pageerror', (error) => errors.push(error.message));
    await expect(second).toHaveURL(new RegExp(`/resume/${id}$`));
    await expect(second.getByTestId('message-user')).toContainText('Count for me');
    const resumed = second.getByTestId('message-assistant');
    await expect(resumed).toContainText('Counting to thirty');
    await expect(second.getByTestId('status')).toHaveText('Status: streaming');
    await expect(resumed).toContainText(DONE, { timeout: 30_000 });
    await expect(second.getByTestId('status')).toHaveText('Status: ready');

    await expect(ai).toContainText(DONE);

    // once finished, the chat is loaded from the store and there is nothing to resume (204)
    const third = await context.newPage();
    await third.goto(`/resume/${id}`);
    await expect(third.getByTestId('message-assistant')).toContainText(DONE);
    await expect(third.getByTestId('status')).toHaveText('Status: ready');
    expect(await third.evaluate(async (id) => (await fetch(`/api/chat/resume/${id}/stream`)).status, id)).toBe(204);
    expect(errors).toEqual([]);
  });

  test('navigating away and back in the same page session resumes the live stream', async ({ page }) => {
    await page.goto('/resume');
    await page.getByTestId('chat-link').waitFor();
    const id = (await page.getByTestId('chat-link').textContent())!.replace('Chat Id:', '').trim();
    await page.goto(`/resume/${id}`);
    await send(page, 'Count again');
    await expect(page.getByTestId('message-assistant')).toContainText('Counting to thirty');

    // leave the route with an in-app transition (the Chat is destroyed, the generation keeps
    // running in this page) and come back. The sidebar links are plain hrefs (full page loads), so
    // the test drives the router through the History API.
    await page.evaluate(() => {
      history.pushState({}, '', '/reasoning');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page.getByPlaceholder('Say something...')).toBeEnabled();
    await expect(page.getByTestId('chat-link')).toHaveCount(0);
    await page.evaluate(() => history.back());
    await expect(page).toHaveURL(new RegExp(`/resume/${id}$`));
    await expect(page.getByTestId('message-user')).toContainText('Count again');
    await expect(page.getByTestId('status')).toHaveText('Status: streaming');
    await expect(page.getByTestId('message-assistant')).toContainText(DONE, { timeout: 30_000 });
    await expect(page.getByTestId('status')).toHaveText('Status: ready');
  });

  test('a reload replays what was generated before it (static build limit)', async ({ page }) => {
    await page.goto('/resume');
    const id = (await page.getByTestId('chat-link').textContent())!.replace('Chat Id:', '').trim();
    await page.goto(`/resume/${id}`);
    await send(page, 'Count once more');
    await expect(page.getByTestId('message-assistant')).toContainText('Counting to thirty: one, two');

    // in the static build the "server" runs in the page: the reload stops the generation, and the
    // reloaded page replays the buffered part of the answer
    await page.reload();
    await expect(page.getByTestId('message-user')).toContainText('Count once more');
    await expect(page.getByTestId('message-assistant')).toContainText('Counting to thirty: one, two');
    await expect(page.getByTestId('status')).toHaveText('Status: ready', { timeout: 10_000 });
    await expect(page.getByTestId('message-assistant')).not.toContainText(DONE);
  });
});
