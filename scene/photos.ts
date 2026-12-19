import type { Photo } from '../types';
import { mixPosition, polar, project, radiusAt, TAU, type Frame } from './layout';

export const MAX_PHOTOS = 8;

export type PhotoHit = { x: number; y: number; size: number; id: number };

// Height and azimuth measured from the front. The first few photos face the viewer.
const slots = [[3.3, 0.08], [1.66, -0.59], [2.14, 0.59], [4.64, -0.34],
  [1.37, 2.73], [3.78, -2.61], [2.75, 1.91], [2.57, -1.94]];

export function drawPhotos(ctx: CanvasRenderingContext2D, photos: Photo[], frame: Frame, photoOrigin: number) {
  const { spread, view, time } = frame;
  const angle = frame.angle - photoOrigin;
  const hits: PhotoHit[] = [];
  const items = photos.map((photo, i) => {
    const [y, a] = slots[i];
    const phi = i * TAU / photos.length + time * 0.08;
    const distance = Math.min(2.65, view.width / view.unit / 2 - 0.7);
    const to = { x: distance * Math.sin(phi), y: 3 + 2.18 * Math.cos(phi), z: 1.56 };
    const initial = polar(radiusAt(y) + 0.16, y, a + angle);
    const p = project(mixPosition(initial, to, spread, 1), 0, view);
    return { ...p, photo, i, front: Math.cos(a + angle) };
  }).sort((a, b) => a.depth - b.depth);

  for (const { x, y, photo, i, front } of items) {
    if (front < -0.1 && spread < 0.5) continue;
    const size = view.unit * (0.82 + spread * 0.45) * (0.83 + 0.17 * Math.max(0, front, spread));
    const { image } = photo;
    const edge = Math.min(image.width, image.height);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(i * 17 + 38 + time * 0.9) * 0.083);
    ctx.scale(size, size);
    ctx.shadowBlur = 13;
    ctx.shadowColor = '#090811d6';
    ctx.fillStyle = '#fff4dd';
    ctx.fillRect(-0.5, -0.53, 1, 1.12);
    ctx.shadowBlur = 0;
    ctx.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, -0.45, -0.47, 0.9, 0.9);
    ctx.fillStyle = '#c9933f';
    ctx.beginPath();
    ctx.arc(0, -0.53, 0.04, 0, TAU);
    ctx.fill();
    ctx.restore();
    hits.unshift({ x, y, size, id: photo.id });
  }
  return hits;
}
