import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { layout, polar, project, radiusAt, STAR_Y } from '../scene/layout';

async function loadScene(page: Page) {
  await page.goto('./');
  await page.waitForSelector('.scene[data-ready=true]');
  await page.evaluate(() => document.fonts.ready);
}

test('production page is self-contained and does not load camera assets at startup', async ({ page }) => {
  const requests: string[] = [], errors: string[] = [];
  page.on('request', req => requests.push(req.url()));
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await loadScene(page);
  await expect(page.locator('.scene')).toHaveAttribute('data-renderer', 'webgl2');
  expect(await page.locator('.landscape').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000);
  expect(requests.every(url => url.startsWith(new URL('./', page.url()).href))).toBeTruthy();
  expect(requests.some(url => /\/(vision|models)\/|gesture-worker/.test(url))).toBeFalsy();
  expect(requests.filter(url => url.endsWith('.webp'))).toEqual([new URL('art/alpine-night.webp', page.url()).href]);
  expect(errors).toEqual([]);
});

test('light and snow controls are reversible without reshuffling the tree', async ({ page }) => {
  await loadScene(page);
  const mode = page.getByTestId('mode');
  // Screenshot the scene above the dock, excluding the button hover/focus state.
  const capture = () => page.screenshot({ clip: { x: 0, y: 75, width: 1280, height: 588 } });
  const initial = await capture();
  await page.getByTestId('light').click();
  await expect(mode).toBeDisabled();
  expect((await capture()).equals(initial)).toBe(false);
  await page.getByTestId('light').click();
  for (const name of ['冰蓝', '多彩', '暖白']) {
    await mode.click();
    await expect(mode).toHaveText(name);
  }
  await page.getByTestId('snow').click();
  await expect(page.getByTestId('snow')).toHaveAttribute('aria-pressed', 'false');
  expect((await capture()).equals(initial)).toBe(false);
  await page.getByTestId('snow').click();
  await expect.poll(async () => (await capture()).equals(initial)).toBe(true);
});

test('dragging, double tapping, keyboard control and fallback drawing', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', req => requests.push(req.url()));
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    canvas.getContext = new Proxy(canvas.getContext, {
      apply: (target, element, args) => args[0] === 'webgl2' ? null : Reflect.apply(target, element, args),
    });
  });
  await loadScene(page);
  expect(requests.some(url => url.includes('/assets/three-'))).toBe(false);
  const scene = page.locator('.scene');
  await expect(scene).toHaveAttribute('data-renderer', 'canvas');
  const before = await scene.screenshot();
  await page.mouse.move(640, 430);
  await page.mouse.down();
  await page.mouse.move(785, 432, { steps: 8 });
  await page.mouse.up();
  expect((await scene.screenshot()).equals(before)).toBe(false);
  await scene.dblclick({ position: { x: 600, y: 320 } });
  await expect(page.getByTestId('magic')).toHaveText('聚合');
  await scene.press('Space');
  await expect(page.getByTestId('magic')).toHaveText('散开');
  await scene.press('ArrowLeft');
  await page.getByTestId('mode').click();
  await expect(page.getByTestId('mode')).toHaveText('冰蓝');
});

test('the canvas fallback still works when the Three.js download is interrupted', async ({ page }) => {
  await page.route('**/assets/three-*.js', route => route.abort());
  await loadScene(page);
  await expect(page.locator('.scene')).toHaveAttribute('data-renderer', 'canvas');
  await page.getByTestId('save').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('.card-preview')).toBeVisible();
});

test('each layout keeps the toolbar inside the visible viewport', async ({ page }) => {
  await loadScene(page);
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.dock')).toBeInViewport({ ratio: 0.99 });
    for (const button of await page.locator('main button:visible').all()) {
      await expect(button).toBeInViewport({ ratio: 0.97 });
    }
    const { unit, base, center } = layout(width, height);
    await page.mouse.click(center, base - 6.33 * unit);
    await expect(page.getByTestId('magic')).toHaveText('聚合');
    await page.getByTestId('magic').click();
  }
});

test('compact postcard controls fit in both orientations and keyboard focus returns on Escape', async ({ page }) => {
  await loadScene(page);
  for (const [width, height] of [[320, 568], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const trigger = page.getByTestId('save');
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '保存图片' })).toBeInViewport({ ratio: 0.99 });
    await expect(dialog.getByRole('button', { name: '复制祝福链接' })).toBeInViewport({ ratio: 0.99 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
});

test('making a card during a slow orientation change waits for the new background', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const portrait = '**/alpine-night-mobile.webp';
  await page.route(portrait, async route => {
    await gate;
    await route.continue();
  });
  await loadScene(page);
  const request = page.waitForRequest(portrait);
  await page.setViewportSize({ width: 320, height: 568 });
  await request;
  try {
    await page.getByTestId('save').press('Enter');
    await expect(page.getByText('正在生成贺卡…')).toBeVisible();
  } finally {
    release();
  }
  const preview = page.locator('.card-preview');
  await expect(preview).toHaveAttribute('width', '320');
  await expect(preview).toHaveAttribute('height', '568');
  await expect(page.getByRole('button', { name: '保存图片' })).toBeEnabled();
});

test('a cancelled card does not interrupt another dialog when the scene finishes loading', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/assets/three-*.js', async route => {
    await gate;
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  try {
    await page.getByTestId('save').click();
    await expect(page.getByText('正在生成贺卡…')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('photo').click();
  } finally {
    release();
  }
  await page.waitForSelector('.scene[data-ready=true]');
  await expect(page.getByRole('dialog', { name: '照片挂饰' })).toBeVisible();
  await expect(page.locator('.card-preview')).toHaveCount(0);
});

test('add private photo, click its ornament, download a custom PNG and remove it', async ({ page }) => {
  await loadScene(page);
  // The first photo should face the viewer even if the tree was turned around.
  for (let i = 0; i < 12; i++) await page.locator('.scene').press('ArrowLeft');
  const calls: string[] = [];
  page.on('request', req => { if (/^https?:/.test(req.url())) calls.push(req.url()); });
  await page.getByTestId('photo').click();
  await page.locator('input[type=file]').setInputFiles('public/art/alpine-night.webp');
  await expect(page.locator('.thumb')).toHaveCount(1);
  await page.getByText(/回到圣诞树/).click();
  const photo = project(polar(radiusAt(3.3) + 0.16, 3.3, 0.08), 0, layout(1280, 800));
  await page.mouse.click(photo.x, photo.y);
  await expect(page.getByRole('heading', { name: '照片预览' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('save').click();
  await page.getByLabel('写一句祝福').fill('星光送给你');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存图片' }).click();
  const card = await download;
  expect(card.suggestedFilename()).toBe('Merry-Christmas.png');
  const bytes = await readFile(await card.path());
  expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
  expect(bytes.readUInt32BE(16)).toBe(1280);
  expect(bytes.readUInt32BE(20)).toBe(800);
  await expect(page.locator('h1')).toContainText('星光送给你');
  await page.getByTestId('photo').click();
  await page.getByRole('button', { name: '查看照片 1' }).click();
  await page.getByRole('button', { name: '摘下照片' }).click();
  await expect(page.locator('.thumb')).toHaveCount(0);
  expect(calls).toEqual([]);
});

test('the album handles unreadable files, limits the selection to eight and clears on reload', async ({ page }) => {
  await loadScene(page);
  await page.getByTestId('photo').click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toContainText('无法读取');
  await expect(page.locator('.thumb')).toHaveCount(0);
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await input.setInputFiles(Array.from({ length: 9 }, (_, i) => ({
    name: 'photo-' + i + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  })));
  await expect(page.locator('.thumb')).toHaveCount(8);
  await expect(page.getByRole('alert')).toContainText('最多挂 8 张');
  await expect(page.getByRole('button', { name: '选择照片' })).toHaveCount(0);
  await page.reload();
  await page.getByTestId('photo').click();
  await expect(page.getByRole('button', { name: '选择照片' })).toBeVisible();
  await expect(page.locator('.thumb')).toHaveCount(0);
});

test('native sharing sends only the latest PNG and cancelling leaves the card open', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await loadScene(page);
  const requests = await page.evaluateHandle(() => {
    const attempts: ShareData[] = [];
    Object.defineProperties(navigator, {
      canShare: { value: (data: ShareData) => data.files?.[0].type === 'image/png' },
      share: { value: async (data: ShareData) => {
        attempts.push(data);
        if (attempts.length === 1) throw new DOMException('Cancelled', 'AbortError');
      } },
    });
    return attempts;
  });
  await page.getByTestId('save').click();
  const share = page.getByRole('button', { name: '分享图片' });
  await expect(share).toBeEnabled();
  expect(await requests.evaluate(list => list.length)).toBe(0);
  await share.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByLabel('写一句祝福').fill('愿你闪闪发光');
  await share.click();
  await expect(page.locator('h1')).toContainText('愿你闪闪发光');
  const result = await requests.evaluate(async list => {
    const data = list[1];
    const file = data.files![0];
    const image = await createImageBitmap(file);
    const preview = document.querySelector<HTMLCanvasElement>('.card-preview')!;
    const copy = document.createElement('canvas');
    copy.width = image.width;
    copy.height = image.height;
    copy.getContext('2d')!.drawImage(image, 0, 0);
    image.close();
    return {
      fields: Object.keys(data), count: data.files!.length, type: file.type, name: file.name,
      samePixels: copy.toDataURL() === preview.toDataURL(),
    };
  });
  expect(result).toEqual({ fields: ['files'], count: 1, type: 'image/png', name: 'Merry-Christmas.png', samePixels: true });
});

test('motion pauses while editing and the tree returns to its chosen angle after gathering', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await loadScene(page);
  const snow = page.locator('.scene canvas').last();
  const fingerprint = () => snow.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const firstFrame = await fingerprint();
  await expect.poll(async () => (await fingerprint()) !== firstFrame).toBe(true);
  await page.getByTestId('photo').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const paused = await fingerprint();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect((await fingerprint()) === paused).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await fingerprint()) !== paused).toBe(true);

  // Only the tree occupies this crop with both effects disabled.
  const capture = () => page.screenshot({ clip: { x: 500, y: 278, width: 280, height: 280 } });
  await page.getByTestId('light').click();
  await page.getByTestId('snow').click();
  await page.locator('.scene').press('ArrowRight');
  const initial = await capture();
  await page.getByTestId('magic').click();
  // Advance far enough for the cloud to start its own automatic rotation,
  // including on software renderers where frame times are capped at 130 ms.
  await page.evaluate(() => new Promise<void>(resolve => {
    let elapsed = 0, previous = performance.now();
    function step(now: number) {
      elapsed += Math.min(130, now - previous);
      previous = now;
      if (elapsed >= 1850) resolve();
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }));
  expect((await capture()).equals(initial)).toBe(false);
  await page.getByTestId('magic').click();
  await expect.poll(async () => (await capture()).equals(initial), { timeout: 9000 }).toBe(true);
});

test.describe('touch and high-density screens', () => {
  test.use({ deviceScaleFactor: 2, hasTouch: true, viewport: { width: 393, height: 852 } });
  test('a double tap on the star toggles once and the card keeps its framing after rotation', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await loadScene(page);
    const insets = { top: 59, bottom: 34 };
    await page.addStyleTag({ content: ':root { --safe-top: 59px; --safe-bottom: 34px; }' });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    const star = project(polar(0, STAR_Y, 0), 0, layout(393, 852, insets));
    await page.touchscreen.tap(star.x, star.y);
    await page.touchscreen.tap(star.x, star.y);
    await expect(page.getByTestId('magic')).toHaveText('聚合');
    await page.getByTestId('save').tap();
    const preview = page.locator('.card-preview');
    const card = () => preview.evaluate((el: HTMLCanvasElement) => el.toDataURL());
    await page.getByLabel('写一句祝福').fill('快乐过冬');
    const portrait = await card();
    await page.setViewportSize({ width: 852, height: 393 });
    await page.addStyleTag({ content: ':root { --safe-top: 0px; --safe-bottom: 0px; }' });
    await page.getByLabel('写一句祝福').fill('新年快乐');
    await expect.poll(async () => (await card()) !== portrait).toBe(true);
    await page.getByLabel('写一句祝福').fill('快乐过冬');
    await expect.poll(async () => (await card()) === portrait).toBe(true);
    await page.getByRole('button', { name: '复制祝福链接' }).tap();
    const link = await page.getByLabel('手动复制祝福链接').inputValue();
    expect(new URLSearchParams(new URL(link).hash.slice(1)).get('wish')).toBe('快乐过冬');
  });
});

test('a greeting link round-trips without carrying photos, camera or source parameters', async ({ page }) => {
  await page.addInitScript(() => {
    let value = '';
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => { value = text; }, readText: async () => value },
    });
  });
  await page.goto('./?private=not-for-sharing');
  await page.waitForSelector('.scene[data-ready=true]');
  await page.getByTestId('mode').click();
  await page.getByTestId('snow').click();
  await page.getByTestId('magic').click();
  await page.getByTestId('save').click();
  await page.getByLabel('写一句祝福').fill('星光与你🎄');
  await page.getByRole('button', { name: '复制祝福链接' }).click();
  await expect(page.getByText('链接已复制')).toBeVisible();
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(url.search).toBe('');
  const params = new URLSearchParams(url.hash.slice(1));
  expect(Object.fromEntries(params)).toEqual({
    wish: '星光与你🎄', color: 'ice', lights: '1', snow: '0', stars: '1',
  });
  await page.goto(url.href);
  await expect(page.locator('h1')).toContainText('星光与你🎄');
  await expect(page.getByTestId('mode')).toHaveText('冰蓝');
  await expect(page.getByTestId('snow')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('magic')).toHaveText('聚合');
  await expect(page.getByTestId('gesture')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('music')).toHaveAttribute('aria-pressed', 'false');
});

test('mobile camera and postcard buttons fit alongside display cutouts', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const images: string[] = [];
  page.on('request', req => { if (req.url().endsWith('.webp')) images.push(req.url()); });
  await loadScene(page);
  expect(images).toEqual([new URL('art/alpine-night-mobile.webp', page.url()).href]);
  await page.addStyleTag({ content: ':root { --safe-top: 59px; --safe-bottom: 34px; }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect((await page.getByTestId('save').boundingBox())?.y).toBeGreaterThan(59);
  const dock = await page.locator('.dock').boundingBox();
  expect(dock!.y + dock!.height).toBeLessThan(852 - 34);
  await page.getByTestId('gesture').click();
  await expect(page.getByText('等待手势')).toBeVisible({ timeout: 15000 });
  const camera = await page.locator('.gesture-panel').boundingBox();
  const view = layout(393, 852, { top: 59, bottom: 34 });
  expect(camera!.y + camera!.height).toBeLessThan(view.base - 6.7 * view.unit);
  await page.getByTestId('gesture').click();
});
