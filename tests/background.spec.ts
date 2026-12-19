import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, launchOptions: { args: [] } });

test('a portrait phone fetches the desktop background only after rotating', async ({ page }) => {
  const pictures: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('.webp')) pictures.push(request.url());
  });
  await page.goto('./');
  await page.locator('.scene[data-ready=true]').waitFor();
  const mobile = new URL('art/alpine-night-mobile.webp', page.url()).href;
  const desktop = new URL('art/alpine-night.webp', page.url()).href;
  const selected = () => page.locator('.landscape').evaluate((image: HTMLImageElement) =>
    image.complete && image.naturalWidth ? image.currentSrc : '');
  await expect.poll(selected).toBe(mobile);
  expect(pictures).toEqual([mobile]);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(selected).toBe(desktop);
  expect(pictures).toEqual([mobile, desktop]);
});
