// The main path, on a phone and on a desktop: set up, open an album, play it
// on "This browser", find the rest of the album in the queue, remove a track,
// skip to the next one.

import { expect, test } from '@playwright/test';
import { playButton, setUp, signIn, swipe } from './helpers';

test.beforeAll(async ({ request }) => setUp(request));

test('play an album on this browser, then edit the queue', async ({ page, isMobile }) => {
  await signIn(page);

  await page.getByRole('link', { name: /Fake Album/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Fake Album' })).toBeVisible();
  await expect(page.getByRole('main').getByText('Song Three')).toBeVisible();

  await page.getByRole('button', { name: 'Play', exact: true }).first().click();
  await playButton(page, 'Pause');
  await expect(page.getByRole('contentinfo').getByText('Song One').filter({ visible: true })).toBeVisible();

  // The rest of the album comes next. On a phone the queue opens from the player.
  if (isMobile) {
    await page.getByRole('button', { name: 'Open the player' }).first().click();
    await page.getByRole('button', { name: 'Queue', exact: true }).click();
  } else {
    await page.getByRole('button', { name: /^Queue/ }).first().click();
  }
  const queue = page.getByRole('region', { name: 'Queue' });
  await expect(queue.getByText('Next from: Fake Album')).toBeVisible();
  await expect(queue.getByRole('button', { name: /Song Two/ })).toBeVisible();
  await expect(queue.getByRole('button', { name: /Song Three/ })).toBeVisible();

  // Remove "Song Two" (swipe left on a phone, ✕ on a desktop): "Song Three" is next.
  const row = queue.getByRole('listitem').filter({ hasText: 'Song Two' });
  await expect(row.getByLabel('Drag to reorder')).toBeVisible();
  if (isMobile) {
    await swipe(page, row, 'left');
  } else {
    await row.hover();
    await row.getByRole('button', { name: 'Remove from queue' }).click();
  }
  await expect(queue.getByText('Song Two')).toHaveCount(0);

  // Skip ahead: Next on a desktop; on a phone the queue sheet covers the
  // player, so tap the track in the queue.
  if (isMobile) await queue.getByRole('button', { name: /Song Three/ }).click();
  else await page.getByRole('contentinfo').getByRole('button', { name: 'Next', exact: true }).click();
  await expect(queue.getByRole('button', { name: /Song Three/ })).toHaveCount(1);
  await expect(queue.getByText('Now playing').locator('xpath=following-sibling::button[1]')).toContainText('Song Three');
});
