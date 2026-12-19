import { LIGHT_MODES, type LightMode } from '../types';
import { GIFTS, type Ornament } from './model';
import { project, randomSequence, STAR_Y, TAU, type Frame, type Layout } from './layout';

export function resizeLayer(canvas: HTMLCanvasElement, { width, height }: Layout, ratio: number) {
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

function bloom(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function rays(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, opacity: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = opacity;
  for (let i = 0; i < 8; i++) {
    const length = (i % 2 ? 0.58 : 1) * r;
    const width = r * 0.016;
    const grad = ctx.createLinearGradient(0, 0, length, 0);
    grad.addColorStop(0, '#fff9c7');
    grad.addColorStop(1, 'rgba(255, 212, 114, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.fill();
    ctx.rotate(Math.PI / 4);
  }
  ctx.restore();
}

const random = randomSequence(1851);
const dust = Array.from({ length: 205 }, () => ({
  y: random(), orbit: random() * TAU, size: random() ** 3, speed: 0.16 + random() * 0.16,
}));

export function drawAtmosphere(ctx: CanvasRenderingContext2D, frame: Frame, lights: boolean) {
  const { time, spread, view } = frame;
  const { width, height, unit, center, base } = view;
  ctx.clearRect(0, 0, width, height);
  const shade = ctx.createLinearGradient(0, height * 0.76, 0, height);
  shade.addColorStop(0, 'rgba(3, 13, 37, 0)');
  shade.addColorStop(1, 'rgba(2, 9, 27, 0.88)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, height * 0.76, width, height * 0.24);
  ctx.globalCompositeOperation = 'lighter';
  if (lights) {
    for (const offset of [-1.21, 0.95]) {
      bloom(ctx, center + offset * unit, base + 0.14 * unit, 1.94 * unit, 0.44 * unit, '#ffc86952');
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  bloom(ctx, center, base, unit * 2.2, unit * 0.38, '#04112a82');
  if (spread < 0.44) bloom(ctx, center, base, unit * 0.64, unit * 0.091, '#030e22d9');
  for (const gift of GIFTS) {
    const p = project({ x: gift.x, y: 0, z: gift.z }, 0, view);
    bloom(ctx, p.x, p.y, gift.w * unit * 0.95, gift.w * unit * 0.18, '#000e25d5');
  }
  const star = project({ x: 0, y: STAR_Y, z: 0 }, 0, view);
  const pulse = 0.97 + Math.sin(time * 1.72) * 0.06;
  ctx.globalCompositeOperation = 'lighter';
  const r = unit * pulse;
  bloom(ctx, star.x, star.y, 1.47 * r, 1.47 * r, '#ffb33231');
  bloom(ctx, star.x, star.y, 0.75 * r, 0.75 * r, '#ff9f277a');
  bloom(ctx, star.x, star.y, 0.42 * r, 0.42 * r, '#ffd25de3');
  rays(ctx, star.x, star.y, r * 1.16, 0.77);
  if (lights || spread > 0) {
    for (const mote of dust) {
      const t = (mote.y + time * 0.013) % 1;
      const phi = mote.orbit + time * mote.speed;
      const radius = (1 - t) * 2.06 + 0.28 + mote.size * 0.52 + spread;
      const x = center + radius * Math.cos(phi) * unit;
      const y = base - (t * 6.35 + 0.31 + Math.sin(phi) * 0.1) * unit;
      const size = (0.004 + 0.013 * mote.size) * unit;
      const visibility = (0.6 + 0.4 * Math.sin(time * 2 + phi * 5)) * Math.sin(t * Math.PI);
      ctx.globalAlpha = visibility;
      ctx.fillStyle = '#ffcf75';
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fill();
      if (mote.size > 0.7) rays(ctx, x, y, size * 5.5, visibility);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function createSnow() {
  const random = randomSequence(1201);
  const snow = Array.from({ length: 660 }, () => ({
    x: random(), y: random(), size: Math.pow(random(), 2.6), phase: random() * TAU, speed: random(),
  }));
  // A shared soft flake sprite avoids full-canvas shadow blurs every frame.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const context = sprite.getContext('2d')!;
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.23, '#f2f9ffff');
  gradient.addColorStop(0.52, '#eaf6ff72');
  gradient.addColorStop(1, '#d3eeff00');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);

  return (ctx: CanvasRenderingContext2D, { view, time }: Frame, enabled: boolean) => {
    const { width, height } = view;
    ctx.clearRect(0, 0, width, height);
    if (!enabled) return;
    const count = Math.min(snow.length, Math.ceil(width * height / 2640));
    for (let i = 0; i < count; i++) {
      const p = snow[i];
      const diameter = 1.7 + p.size * 7.2;
      const y = (p.y * height + time * (15 + 43 * p.size + 16 * p.speed)) % (height + diameter) - diameter;
      const drift = Math.sin(time * 0.48 + p.phase + y / 104) * 11 + time * 5;
      const x = (p.x * width + drift + width) % (width + diameter) - diameter;
      ctx.globalAlpha = 0.37 + 0.36 * p.speed + 0.16 * Math.sin(p.phase + time);
      ctx.drawImage(sprite, x, y, diameter, diameter);
    }
    ctx.globalAlpha = 1;
  };
}

// The glow of exposed bulbs changes much faster than the branches. Composite a
// small, reusable reflection above the last rendered frame instead of sending
// the whole tree to the GPU again for every flicker.
export function createTwinkles(bulbs: Ornament[]) {
  let palette: LightMode | undefined;
  let sprites: HTMLCanvasElement[] = [];
  return (ctx: CanvasRenderingContext2D, frame: Frame, mode: LightMode) => {
    if (palette !== mode) {
      palette = mode;
      sprites = LIGHT_MODES[mode].colors.map(color => {
        const image = document.createElement('canvas');
        image.width = image.height = 96;
        const g = image.getContext('2d')!;
        bloom(g, 48, 48, 46, 46, color + '5c');
        bloom(g, 48, 48, 16, 16, color + 'ce');
        rays(g, 48, 48, 43, 1);
        bloom(g, 48, 48, 9, 9, '#fffff4');
        return image;
      });
    }
    const { view, angle, time, spread } = frame;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const bulb of bulbs) {
      const pulse = (0.5 + Math.sin(time * (1.4 + 0.22 * bulb.phase) + bulb.phase * 16) * 0.5) ** 5;
      if (pulse < 0.015) continue;
      const { x, y, depth } = project(bulb.from, angle, view);
      if (depth < 0.18) continue;
      const size = bulb.size * view.unit * (4.5 + 2.5 * pulse);
      ctx.globalAlpha = pulse * (1 - spread * 5);
      ctx.drawImage(sprites[bulb.color], x - size / 2, y - size / 2, size, size);
    }
    ctx.restore();
  };
}
