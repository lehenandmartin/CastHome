// Shared by the end-to-end tests.

import { expect, type Locator, type Page, type APIRequestContext } from '@playwright/test';

const SUBSONIC = 'http://127.0.0.1:4599';
export const PASSWORD = 'letmein';

/** First run: the setup is open to whoever comes first (done once per run). */
export async function setUp(request: APIRequestContext) {
  const status = await (await request.get('/api/status')).json();
  if (!status.setup_required) return;
  const r = await request.post('/api/setup', {
    data: {
      navidrome: { url: SUBSONIC, public_url: 'http://subsonic.test:4599', username: 'me', password: 'sesame' },
      access: { mode: 'password', password: PASSWORD, remember: true },
    },
  });
  expect(r.ok(), await r.text()).toBeTruthy();
}

/** Sign in, then start from an empty queue (it lives on the server). */
export async function signIn(page: Page) {
  await page.goto('/');
  await page.getByLabel(/password/i).fill(PASSWORD);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByRole('link', { name: /Fake Album/ }).first()).toBeVisible();
  expect((await page.request.delete('/api/queue')).ok()).toBeTruthy();
  await page.reload();
}

/** The play/pause button of the player bar shows `label` ("Play" or "Pause"). */
export async function playButton(page: Page, label: 'Play' | 'Pause') {
  await expect(page.getByRole('contentinfo').getByRole('button', { name: label, exact: true }).filter({ visible: true })).toBeVisible();
}

/** A real finger swipe across `target`, over 60 % of its width (touch events,
    which the page sees as touch pointers). */
export async function swipe(page: Page, target: Locator, direction: 'left' | 'right') {
  const box = await target.boundingBox();
  if (!box) throw new Error('nothing to swipe');
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  const touch = (type: string, x: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const sign = direction === 'left' ? -1 : 1;
  const from = box.x + box.width * (direction === 'left' ? 0.8 : 0.2);
  const distance = box.width * 0.6;
  await touch('touchStart', from);
  for (let i = 1; i <= 10; i++) await touch('touchMove', from + (sign * distance * i) / 10);
  await touch('touchEnd', from + sign * distance);
  await cdp.detach();
}
