import { expect, test } from '@playwright/test';

// the generative UI showcase (an Ember original): one answer streams reasoning, a weather tool card,
// a data-itinerary part rewritten in place, sources, text and a bookHotel tool that waits for approval
test('generative-ui: suggestion → weather card, itinerary, sources, approved booking', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/generative-ui');

  await page.getByRole('button', { name: /Plan a weekend in Berlin/ }).click();

  const user = page.getByTestId('message-user');
  await expect(user).toHaveText('Plan a weekend in Berlin');

  const ai = page.getByTestId('message-assistant');
  // reasoning: open while streaming, folded once done
  const reasoning = ai.getByTestId('reasoning');
  await expect(reasoning).toContainText('The user wants a weekend in Berlin');
  await expect(reasoning).toContainText(/Thought for \d+s/);
  await expect(reasoning).not.toHaveAttribute('open');

  // weather card: loading, then the temperature and a 5-day forecast
  const weather = ai.getByTestId('weather-card');
  await expect(weather.getByTestId('weather-temperature')).toHaveText('21°');
  await expect(weather).toContainText('Berlin, Germany');
  await expect(weather).toContainText('Partly cloudy');
  await expect(weather.locator('.gx-forecast li')).toHaveCount(5);

  // itinerary: one data part, updated in place until all 5 stops are done
  const itinerary = ai.getByTestId('itinerary');
  await expect(itinerary).toHaveCount(1);
  await expect(itinerary.getByTestId('itinerary-count')).toHaveText('5/5');
  await expect(itinerary.getByTestId('itinerary-item')).toHaveCount(5);
  await expect(itinerary.locator('[data-status="loading"]')).toHaveCount(0);
  await expect(itinerary).toContainText('Museum Island');

  // sources and text
  await expect(ai.getByTestId('source')).toHaveCount(3);
  await expect(ai.getByTestId('source').first()).toHaveAttribute('href', 'https://en.wikivoyage.org/wiki/Berlin');
  await expect(ai).toContainText("It's 21°C and partly cloudy in Berlin");

  // the booking waits for approval
  const hotel = ai.getByTestId('hotel-card');
  await expect(hotel).toContainText('Hotel Spree Lofts');
  await expect(hotel).toContainText('Needs your approval');
  await expect(hotel).toContainText('€330');
  await hotel.getByRole('button', { name: 'Approve booking' }).click();

  // sent back automatically: the tool runs and the model confirms, in the same assistant message
  await expect(hotel.getByTestId('hotel-confirmation')).toHaveText(/Confirmation BER-\d{4}/);
  await expect(ai).toContainText("Done! You're booked at Hotel Spree Lofts");
  await expect(ai).toHaveCount(1);
  await expect(page.getByTestId('status')).toHaveText('Ready');
  // the caret is gone once the text is done
  await expect(ai.locator('.gx-caret')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('generative-ui: denying the booking, and the weather prompt', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/generative-ui');

  await page.getByRole('button', { name: /Book me a hotel in Paris/ }).click();
  const hotel = page.getByTestId('hotel-card');
  await expect(hotel).toContainText('Maison Lumière');
  await hotel.getByRole('button', { name: 'Deny' }).click();
  await expect(hotel).toContainText('You declined this booking');
  await expect(page.getByTestId('message-assistant')).toContainText("No problem, I didn't book anything.");
  // the reply may still be streaming: a send while busy is ignored (as upstream), so wait for ready
  await expect(page.getByTestId('status')).toHaveText('Ready');

  const input = page.getByPlaceholder('Ask about weather, plans or hotels…');
  await input.fill("What's the weather in Tokyo?");
  await input.press('Enter');
  const answer = page.getByTestId('message-assistant').nth(1);
  await expect(answer.getByTestId('weather-temperature')).toHaveText('26°');
  await expect(answer).toContainText("It's 26°C and sunny in Tokyo right now");

  expect(errors).toEqual([]);
});
