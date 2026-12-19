import { LIGHT_MODES } from '../types';
import { resizeLayer } from './atmosphere';
import { mixPosition, polar, project, randomSequence, STAR_Y, TAU, type Frame, type Layout } from './layout';
import { GIFTS, ORNAMENT_COLORS, type TreeModel } from './model';
import type { Stage } from './renderer';

// Pre-render small pine sprays once. Turning the tree only needs one stamped
// image per branch, including on phones without an accelerated 3D context.
function makeSprigs() {
  const random = randomSequence(721);
  return Array.from({ length: 7 }, (_, index) => {
    const image = document.createElement('canvas');
    image.width = 384;
    image.height = 184;
    const ctx = image.getContext('2d')!;
    const line = (x: number, y: number, u: number, v: number, tint: string, width: number) => {
      ctx.strokeStyle = tint;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.stroke();
    };
    const colors = ['#0b2927', '#103e30', '#12523f', '#236549', '#447563', '#94b4b4'];
    line(0, 92, 345, 92, '#32261b', 5);
    for (let i = 0; i < 25; i++) {
      const start = i * 13;
      for (const sign of [1, -1]) {
        const y = 92 + 11 * Math.sin(start / 98);
        const w = 24 + 26 * random();
        const h = (0.85 + 0.37 * random()) * sign * (55 - 1.73 * i);
        line(start, y, start + w, y + h, '#15392c', 4);
        for (let j = 0; j < 24; j++) {
          const t = j / 25, x1 = start + w * t, y1 = y + h * t;
          const shade = Math.floor((i / 25 + random() + t) * 1.6);
          const snowy = index % 3 === 0 && sign < 0 && shade > 2 && random() < 0.36;
          const s = j % 2 ? -1 : 1;
          line(x1, y1, x1 + w * 0.28 + s * h * 0.19, y1 + h * 0.27 - s * w * 0.17,
            colors[snowy ? 5 : shade], random() * 2.5 + 1.5);
        }
      }
    }
    return image;
  });
}

// Software renderer for browsers without WebGL 2. The needles are cached until
// the view changes. Bulbs, the star and decorations remain independently animated.
export function createFallback(canvas: HTMLCanvasElement, model: TreeModel): Stage {
  const sprigs = makeSprigs();
  const branches = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D, pine: CanvasRenderingContext2D;
  let lastAngle = NaN;

  function paintBranches(view: Layout, angle: number) {
    const { center, base, unit } = view;
    pine.clearRect(0, 0, view.width, view.height);
    pine.fillStyle = '#412620';
    pine.fillRect(center - unit * 0.14, base - 1.18 * unit, 0.28 * unit, 1.18 * unit);
    const branches = model.boughs.map((b, i) => {
      const tip = project(polar(b.length, b.endY, b.yaw), angle, view);
      const root = project({ x: 0, y: b.endY + b.drop, z: 0 }, 0, view);
      return { b, i, tip, root };
    }).sort((a, b) => a.tip.depth - b.tip.depth);

    for (const { b, i, root, tip } of branches) {
      const x = tip.x - root.x, y = tip.y - root.y;
      const length = Math.hypot(x, y) + unit * 0.14;
      const thickness = (0.29 + b.length * 0.41) * unit;
      pine.save();
      pine.translate(root.x, root.y);
      pine.scale(x >= 0 ? 1 : -1, 1);
      pine.rotate(Math.atan2(y, Math.abs(x)));
      pine.drawImage(sprigs[i % sprigs.length], 0, -thickness / 2, length, thickness);
      pine.restore();
    }
    pine.strokeStyle = '#f6c562';
    pine.lineWidth = Math.max(0.85, unit * 0.017);
    for (const strand of model.garland) {
      pine.beginPath();
      for (const point of strand) {
        const p = project(point, angle, view);
        if (p.depth > 0) pine.lineTo(p.x, p.y);
        else pine.moveTo(p.x, p.y);
      }
      pine.stroke();
    }
  }

  function drawPresentsAndStar({ view, time }: Frame) {
    ctx.save();
    for (const box of GIFTS) {
      const p = project({ x: box.x, y: 0, z: box.z }, 0, view);
      const w = box.w * view.unit, h = box.h * view.unit;
      const paper = ctx.createLinearGradient(p.x, p.y - h, p.x, p.y);
      paper.addColorStop(0, '#0a0c2200');
      paper.addColorStop(1, '#0b0f2c64');
      ctx.fillStyle = box.paper;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = paper;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = box.paper;
      ctx.fillRect(p.x - w * 0.53, p.y - h, w * 1.06, h * 0.17);
      ctx.fillStyle = box.ribbon;
      ctx.fillRect(p.x - w * 0.07, p.y - h, w * 0.14, h);
      ctx.strokeStyle = box.ribbon;
      ctx.lineWidth = w * 0.051;
      for (const sign of [1, -1]) {
        ctx.beginPath();
        ctx.ellipse(p.x + sign * w * 0.13, p.y - h - w * 0.08, w * 0.16, w * 0.062, -sign * 0.38, 0, TAU);
        ctx.stroke();
      }
    }
    const p = project({ x: 0, y: STAR_Y, z: 0 }, 0, view);
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(time) * 0.04);
    ctx.fillStyle = '#ffe585';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 ? 0.18 : 0.43) * view.unit;
      ctx.lineTo(Math.sin(i * Math.PI / 5) * r, -Math.cos(i * Math.PI / 5) * r);
    }
    ctx.fill();
    ctx.restore();
  }

  return {
    resize(view, ratio) {
      ctx = resizeLayer(canvas, view, ratio);
      pine = resizeLayer(branches, view, ratio);
      lastAngle = NaN;
    },
    draw(frame, settings) {
      const { time, angle, view, spread } = frame;
      const { width, height, unit } = view;
      ctx.clearRect(0, 0, width, height);
      if (spread < 1) {
        if (angle !== lastAngle) paintBranches(view, angle);
        lastAngle = angle;
        ctx.globalAlpha = 1 - spread;
        ctx.drawImage(branches, 0, 0, width, height);
        ctx.globalAlpha = 1;
      }
      drawPresentsAndStar(frame);
      for (const b of model.baubles) {
        const p = project(mixPosition(b.from, b.to, spread, view.cloudScale), angle, view);
        if (p.depth < 0 && spread < 0.5) continue;
        const r = b.size * unit;
        const gradient = ctx.createRadialGradient(p.x - 0.36 * r, p.y - r * 0.47, 0, p.x, p.y, r);
        gradient.addColorStop(0, '#ffffeb');
        gradient.addColorStop(0.31, ORNAMENT_COLORS[b.color]);
        gradient.addColorStop(1, '#4d2122');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fill();
      }
      if (!settings.lightsOn && !spread) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bulb of model.bulbs) {
        const p = project(mixPosition(bulb.from, bulb.to, spread, view.cloudScale), angle, view);
        if (p.depth < -0.08 && spread < 0.5) continue;
        const r = bulb.size * unit * (0.54 + 0.17 * Math.cos(bulb.phase + time * 2));
        const color = LIGHT_MODES[settings.colorMode].colors[bulb.color];
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
        glow.addColorStop(0, '#fffbd5');
        glow.addColorStop(0.092, color);
        glow.addColorStop(0.35, color + '3d');
        glow.addColorStop(1, color + '00');
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - r * 4, p.y - r * 4, r * 8, r * 8);
      }
      ctx.restore();
    },
    dispose() {
      branches.width = branches.height = 0;
      for (const sprig of sprigs) sprig.width = 0;
    },
  };
}
