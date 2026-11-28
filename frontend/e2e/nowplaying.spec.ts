// Now Playing on a phone: swipe the cover to change track, shuffle and repeat
// show whether they are on, and the queue offers a radio from the track playing.

import { expect, test } from '@playwright/test';
import { playButton, setUp, signIn, swipe } from './helpers';

test.beforeAll(async ({ request }) => setUp(request));
test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'touch gestures are for phones'));

test('swipe the cover for the next and previous track', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: /Fake Album/ }).first().click();
  await page.getByRole('button', { name: 'Play', exact: true }).first().click();
  await playButton(page, 'Pause');
  await page.getByRole('button', { name: 'Open the player' }).first().click();

  const np = page.getByRole('dialog', { name: 'Now Playing' });
  const title = np.getByRole('heading', { level: 2 });
  const cover = np.locator('.art');
  await expect(title).toHaveText('Song One');

  await swipe(page, cover, 'left');
  await expect(title).toHaveText('Song Two');
  await swipe(page, cover, 'right');
  await expect(title).toHaveText('Song One');
  // A sideways swipe does not close Now Playing.
  await expect(np).toBeVisible();

  // Shuffle: pressed, and shown as on (full ink and a lit dot under it).
  const shuffle = np.getByRole('button', { name: 'Shuffle' });
  const dot = () => shuffle.evaluate((el) => getComputedStyle(el, '::after').content);
  await expect(shuffle).toHaveAttribute('aria-pressed', 'false');
  expect(await dot()).toBe('none');
  await shuffle.click();
  await expect(shuffle).toHaveAttribute('aria-pressed', 'true');
  expect(await dot()).not.toBe('none');
  await shuffle.click();
  await expect(shuffle).toHaveAttribute('aria-pressed', 'false');

  // The queue starts a radio from the track playing, where shuffle used to be.
  await np.getByRole('button', { name: 'Queue', exact: true }).click();
  const queue = page.getByRole('region', { name: 'Queue' });
  await expect(queue.getByRole('button', { name: 'Start radio' })).toBeEnabled();
  await expect(queue.getByRole('button', { name: 'Shuffle' })).toHaveCount(0);
});
