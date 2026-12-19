import type { Photo, TreeSettings } from '../types';
import { createSnow, createTwinkles, drawAtmosphere, resizeLayer } from './atmosphere';
import { createFallback } from './fallback';
import { headingLayout, layout, project, readInsets, STAR_Y, type Frame } from './layout';
import { createModel } from './model';
import { drawPhotos, type PhotoHit } from './photos';
import type { Stage } from './renderer';

export interface SceneState {
  settings: TreeSettings;
  photos: Photo[];
  paused: boolean;
}

export interface SceneSnapshot {
  canvas: HTMLCanvasElement;
  heading: ReturnType<typeof headingLayout>;
  ratio: number;
}

export interface Experience {
  update: (state: SceneState) => void;
  rotate: (radians: number, momentum?: number) => void;
  hitTest: (x: number, y: number) => number | 'star' | null;
  snapshot: (background: HTMLImageElement) => Promise<SceneSnapshot>;
  dispose: () => void;
}

export function createExperience(container: HTMLElement, initial: SceneState): Experience {
  const sky = document.createElement('canvas');
  const front = document.createElement('canvas');
  let world = document.createElement('canvas');
  container.replaceChildren(sky, world, front);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const snow = createSnow();
  const model = createModel();
  const twinkle = createTwinkles(model.bulbs);
  let drawnAngle = NaN, previousSpread = 0;
  let { settings, photos, paused } = initial;
  let rotation = 0, orbit = 0, photoOrigin = 0;
  let slowFrames = 0, wasCompact = false;
  let skyCtx: CanvasRenderingContext2D, frontCtx: CanvasRenderingContext2D;
  let stage: Stage | undefined;
  let disposed = false, previous = 0, velocity = 0, frameId = 0;
  let hits: PhotoHit[] = [];
  let progress = Number(settings.scattered);
  const frame: Frame = { time: 0, angle: 0, spread: progress, view: layout(1, 1) };

  function resize() {
    const width = container.clientWidth, height = container.clientHeight;
    if (!width || !height) return;
    // Bound the fill rate on high-DPI phones and large external displays.
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3_500_000 / (width * height)));
    frame.view = layout(width, height, readInsets());
    skyCtx = resizeLayer(sky, frame.view, dpr);
    frontCtx = resizeLayer(front, frame.view, dpr);
    stage?.resize(frame.view, dpr);
    drawnAngle = NaN;
    requestDraw();
  }

  function paint(force = false, elapsed = 0) {
    if (!skyCtx || !stage) return;
    drawAtmosphere(skyCtx, frame, settings.lightsOn);
    // Keep the browser's composited WebGL layer while its contents are static.
    const moving = frame.angle !== drawnAngle || frame.spread > 0;
    if (moving && Number.isFinite(drawnAngle)) {
      if (elapsed > 0.041) slowFrames = Math.min(4, slowFrames + 1);
      else if (!wasCompact && elapsed > 0) slowFrames = Math.max(0, slowFrames - 1);
    }
    const compact = moving && Number.isFinite(drawnAngle) && slowFrames >= 3 && !force && !paused && !motion.matches;
    if (force || moving || previousSpread || wasCompact) {
      stage.draw(frame, settings, compact);
      wasCompact = compact;
      drawnAngle = frame.angle;
      previousSpread = frame.spread;
    }
    snow(frontCtx, frame, settings.snowEnabled);
    if (settings.lightsOn && frame.spread < 0.2) twinkle(frontCtx, frame, settings.colorMode);
    hits = drawPhotos(frontCtx, photos, frame, photoOrigin);
    if (!container.dataset.ready) container.dataset.ready = 'true';
  }

  function tick(now: number) {
    frameId = 0;
    if (disposed || document.hidden || !stage) return;
    const dt = previous && !paused ? Math.min((now - previous) / 1000, 0.13) : 0;
    previous = now;
    if (motion.matches) {
      progress = Number(settings.scattered);
      velocity = 0;
    } else {
      frame.time += dt;
      rotation += dt * velocity;
      // Only the cloud turns automatically. Reassembling always brings the
      // ornaments back to the last user-selected viewing angle.
      if (progress === 1) {
        const next = orbit + 0.17 * dt;
        orbit = Math.atan2(Math.sin(next), Math.cos(next));
      }
      velocity *= Math.exp(-dt * 4.4);
      if (Math.abs(velocity) < 0.005) velocity = 0;
      progress = Math.min(1, Math.max(0, progress + dt * (settings.scattered ? 0.81 : -0.96)));
    }
    frame.spread = progress * progress * (3 - 2 * progress);
    if (!progress) orbit = 0;
    frame.angle = rotation + orbit * frame.spread;
    paint(false, dt);
    if (!motion.matches && !paused) requestDraw();
  }

  function requestDraw() {
    if (!frameId && !disposed && !document.hidden) frameId = requestAnimationFrame(tick);
  }
  const visibility = () => {
    previous = 0;
    drawnAngle = NaN;
    cancelAnimationFrame(frameId);
    frameId = 0;
    requestDraw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  motion.addEventListener('change', visibility);
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('resize', resize);
  resize();

  function startFallback() {
    if (disposed) return;
    stage?.dispose();
    world.removeEventListener('webglcontextlost', startFallback);
    const replacement = document.createElement('canvas');
    world.replaceWith(replacement);
    world = replacement;
    stage = createFallback(world, model);
    container.dataset.renderer = 'canvas';
    resize();
  }

  async function start() {
    if (disposed) return;
    if (!window.WebGL2RenderingContext) return startFallback();
    const context = world.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) return startFallback();
    const { createRenderer } = await import('./renderer');
    if (disposed) return;
    if (context.isContextLost()) return startFallback();
    stage = createRenderer(world, context, model);
    container.dataset.renderer = 'webgl2';
    world.addEventListener('webglcontextlost', startFallback);
    resize();
  }
  // Defer context allocation past React's initial StrictMode cleanup. The
  // small fallback is already bundled in case the 3D chunk fails to load.
  const ready = Promise.resolve().then(start).catch(error => {
    if (disposed) return;
    console.warn('3D 场景加载失败，切换到轻量模式', error);
    return startFallback();
  });

  return {
    update(state) {
      if (state.settings.lightsOn !== settings.lightsOn || state.settings.colorMode !== settings.colorMode) {
        drawnAngle = NaN;
      }
      if (!photos.length && state.photos.length) photoOrigin = rotation;
      if (paused !== state.paused) previous = velocity = 0;
      ({ settings, photos, paused } = state);
      requestDraw();
    },
    rotate(radians, momentum = 0) {
      rotation += radians;
      velocity = Math.max(-4, Math.min(4, momentum));
      requestDraw();
    },
    hitTest(x, y) {
      for (const hit of hits) {
        if (Math.abs(hit.x - x) < hit.size * 0.52 && Math.abs(hit.y - y) < hit.size * 0.6) return hit.id;
      }
      const star = project({ x: 0, y: STAR_Y, z: 0 }, 0, frame.view);
      return Math.hypot(x - star.x, y - star.y) < frame.view.unit * 0.52 ? 'star' : null;
    },
    async snapshot(background) {
      await ready;
      // A responsive picture can temporarily have no drawable source when
      // the device rotates. Let the browser select and decode the new image.
      if (!background.complete || !background.naturalWidth ||
          frame.view.width !== container.clientWidth || frame.view.height !== container.clientHeight) {
        await new Promise(requestAnimationFrame);
        await background.decode();
      }
      if (!stage || disposed) throw new Error('场景不可用');
      if (frame.view.width !== container.clientWidth || frame.view.height !== container.clientHeight) resize();
      // Capture immediately after rendering. WebGL need not preserve the drawing buffer.
      paint(true);
      const result = document.createElement('canvas');
      result.width = sky.width;
      result.height = sky.height;
      const ctx = result.getContext('2d')!;
      for (const layer of [background, sky, world, front]) {
        ctx.drawImage(layer, 0, 0, result.width, result.height);
      }
      // The keyboard or a device rotation can resize the page while editing.
      // Keep the original heading in CSS pixels for all subsequent exports.
      const { width, height } = frame.view;
      return {
        canvas: result,
        heading: headingLayout(width, height, readInsets().top),
        ratio: skyCtx.getTransform().a,
      };
    },
    dispose() {
      disposed = true;
      stage?.dispose();
      observer.disconnect();
      world.removeEventListener('webglcontextlost', startFallback);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
      motion.removeEventListener('change', visibility);
      cancelAnimationFrame(frameId);
      container.replaceChildren();
      delete container.dataset.ready;
      delete container.dataset.renderer;
    },
  };
}
