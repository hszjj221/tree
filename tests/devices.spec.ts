import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.waitForSelector('.scene[data-ready=true]');
});

test('MediaPipe runs locally on a fake camera, then releases the camera and worker', async ({ page }) => {
  const resources: string[] = [];
  page.on('request', request => resources.push(request.url()));
  const button = page.getByTestId('gesture');
  await button.click();
  await expect(page.getByText('等待手势')).toBeVisible({ timeout: 20000 });
  await expect.poll(() => page.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0);
  expect(resources.some(r => r.endsWith('.task'))).toBe(true);
  expect(resources.some(r => r.endsWith('.wasm'))).toBe(true);
  expect(resources.every(r => r.startsWith(new URL('./', page.url()).href))).toBe(true);
  expect(page.workers().length).toBe(1);
  const track = await page.locator('video').evaluateHandle((el: HTMLVideoElement) => (el.srcObject as MediaStream).getVideoTracks()[0]);
  await expect.poll(() => track.evaluate(t => t.readyState)).toBe('live');
  await button.click();
  await expect.poll(() => track.evaluate(t => t.readyState)).toBe('ended');
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await page.locator('video').evaluate((el: HTMLVideoElement) => el.srcObject)).toBeNull();
  await expect(page.getByTestId('gesture')).toHaveAttribute('aria-pressed', 'false');
});

test('permission denial does not load the model or break scene controls', async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError'); };
  });
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.getByTestId('gesture').click();
  await expect(page.getByRole('alert')).toContainText('未获得摄像头权限');
  expect(requests.some(r => /\.wasm|\.task/.test(r))).toBe(false);
  await page.getByLabel('关闭相机面板').click();
  await page.getByTestId('snow').click();
  await expect(page.getByTestId('snow')).toHaveAttribute('aria-pressed', 'false');
});

test('a camera stream arriving after cancel is immediately stopped', async ({ page }) => {
  const track = await page.evaluateHandle(() => {
    const canvas = document.createElement('canvas');
    const stream = canvas.captureStream();
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.addEventListener('release-stream', () => resolve(stream), { once: true });
    });
    return stream.getVideoTracks()[0];
  });
  await page.getByTestId('gesture').click();
  await expect(page.getByText('请允许使用摄像头')).toBeVisible();
  await page.getByTestId('gesture').click();
  await page.evaluate(() => window.dispatchEvent(new Event('release-stream')));
  await expect.poll(() => track.evaluate(t => t.readyState)).toBe('ended');
  await expect(page.locator('.gesture-panel')).toBeHidden();
  expect(page.workers()).toHaveLength(0);
});

test('without a worker, a model download failure releases the camera and allows retry', async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }));
  const model = '**/models/gesture_recognizer.task';
  await page.context().route(model, route => route.fulfill({ status: 503, body: '' }));
  await page.getByTestId('gesture').click();
  await expect(page.getByRole('alert')).toContainText('模型加载失败', { timeout: 15000 });
  const video = page.locator('video');
  expect(await video.evaluate((el: HTMLVideoElement) => el.srcObject)).toBeNull();
  await page.context().unroute(model);
  await page.getByRole('button', { name: '重试' }).click();
  await expect(page.getByText('等待手势')).toBeVisible({ timeout: 15000 });
  expect(page.workers()).toHaveLength(0);
  const track = await video.evaluateHandle((el: HTMLVideoElement) => (el.srcObject as MediaStream).getVideoTracks()[0]);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await expect.poll(() => track.evaluate(t => t.readyState)).toBe('ended');
  await expect(page.locator('.gesture-panel')).toBeHidden();
});

test('Jingle Bells plays locally after opt-in and suspends in the background', async ({ page }) => {
  const resources: string[] = [];
  page.on('request', request => resources.push(request.url()));
  const audio = await page.evaluateHandle(() => {
    let meter: AnalyserNode | undefined;
    const createGain = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () {
      const gain = createGain.call(this);
      if (!meter) {
        meter = this.createAnalyser();
        gain.connect(meter);
      }
      return gain;
    };
    return {
      state: () => meter?.context.state,
      audible() {
        if (!meter) return false;
        const samples = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(samples);
        return samples.some(value => Math.abs(value) > 0.001);
      },
    };
  });
  const music = page.getByTestId('music');
  await expect(music).toHaveAccessibleName('播放音乐《铃儿响叮当》');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  const state = () => audio.evaluate(m => m.state());
  expect(await state()).toBeUndefined();
  await music.click();
  await expect(music).toHaveAccessibleName('暂停音乐《铃儿响叮当》');
  await expect.poll(() => audio.evaluate(m => m.audible())).toBe(true);
  for (const hidden of [true, false]) {
    await page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await expect.poll(state).toBe(hidden ? 'suspended' : 'running');
    await expect(music).toHaveAttribute('aria-pressed', 'true');
  }
  for (const playing of [false, true, false]) {
    await music.click();
    await expect(music).toHaveAttribute('aria-pressed', String(playing));
    await expect.poll(state).toBe(playing ? 'running' : 'suspended');
  }
  expect(resources).toEqual([]);
});

test('a lost WebGL context is replaced by the canvas scene', async ({ page }) => {
  await page.locator('.scene').evaluate(el => {
    const gl = el.querySelectorAll('canvas')[1].getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  await expect(page.locator('.scene')).toHaveAttribute('data-renderer', 'canvas');
  await page.getByTestId('magic').click();
  await expect(page.getByTestId('magic')).toHaveText('聚合');
});
