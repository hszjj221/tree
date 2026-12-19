import { polar, radiusAt, randomSequence, TAU, type Position } from './layout';

export interface Bough {
  yaw: number;
  endY: number;
  length: number;
  drop: number;
  curve: number;
}

export interface Ornament {
  from: Position;
  to: Position;
  size: number;
  color: number;
  phase: number;
}

export function scatterPoint(random: () => number): Position {
  const v = random() * 2 - 1;
  const r = Math.pow(random(), 0.34);
  return polar(Math.sqrt(1 - v * v) * r * 3.45, 3.06 + v * r * 2.82, random() * TAU);
}

// A single deterministic layout is shared by WebGL and the canvas fallback.
// A resize, a color change or a performance setting never moves decorations.
export function createModel() {
  const random = randomSequence(241225);
  const boughs: Bough[] = [];
  const baubles: Ornament[] = [];
  const bulbs: Ornament[] = [];
  const garland: Position[][] = [];
  for (let layer = 0; layer < 17; layer++) {
    const y = 0.66 + layer * 0.335;
    const count = Math.round(6 + radiusAt(y) * 9);
    const phase = random() * TAU;
    for (let i = 0; i < count; i++) {
      const endY = y + (random() - 0.5) * 0.24;
      const length = radiusAt(endY) * (0.89 + random() * 0.15);
      boughs.push({
        yaw: phase + TAU * (i + 0.42 * random()) / count,
        endY,
        length,
        drop: length * (0.19 + random() * 0.19) - 0.07,
        curve: random() - 0.5,
      });
    }
  }
  const ornament = (from: Position, size: number, color: number) => ({
    from, size, color, to: scatterPoint(random), phase: random() * TAU,
  });
  // A gently draped continuous strand, dense with tiny gold beads and lights.
  const strand: Position[] = [];
  for (let i = 0; i <= 1400; i++) {
    const t = i / 1400;
    const a = TAU * (t * 6.5 - 0.2);
    const y = 5.99 - t * 5.14 - 0.09 * Math.cos(3 * a + 0.6) - 0.13 * Math.cos(a + 0.6);
    const p = polar(radiusAt(y) * 1.025 + 0.045, y, a);
    strand.push(p);
    if (i % 6 === 0) bulbs.push(ornament(p, 0.036 + random() * 0.026, i / 6 % 4));
  }
  garland.push(strand);
  for (let row = 0; row < 11; row++) {
    const y = 0.86 + row * 0.47;
    const count = Math.round(radiusAt(y) * 5.8 + 2);
    const start = row * 2.4;
    for (let i = 0; i < count; i++) {
      const a = start + TAU * (i + random() * 0.35) / count;
      const height = y + (random() - 0.5) * 0.35;
      const size = (0.070 + random() * 0.073) * Math.min(1, radiusAt(height) * 1.2 + 0.4);
      const p = polar(radiusAt(height) * 1.01 + size * 0.59, height, a);
      const tint = random();
      baubles.push(ornament(p, size, tint < 0.48 ? 0 : tint < 0.83 ? 1 : 2));
    }
  }
  for (let i = 0; i < 380; i++) {
    const height = 0.63 + (1 - Math.sqrt(random())) * 5.3;
    const p = polar(radiusAt(height) * (0.81 + random() * 0.235), height, random() * TAU);
    bulbs.push(ornament(p, 0.026 + random() * 0.047, i % 4));
  }
  return { boughs, baubles, bulbs, garland };
}

export type TreeModel = ReturnType<typeof createModel>;

export const ORNAMENT_COLORS = ['#d61b29', '#ffc45b', '#f4f1dd'];
export const GIFTS = [
  { x: -1.76, z: 0.76, w: 0.61, h: 0.56, angle: -0.36, paper: '#ac1321', ribbon: '#ffcb69' },
  { x: -1.29, z: 1.28, w: 0.52, h: 0.4, angle: 0.27, paper: '#f8e3b1', ribbon: '#c62526' },
  { x: -0.77, z: 0.74, w: 0.39, h: 0.51, angle: -0.08, paper: '#164c40', ribbon: '#ffcf68' },
  { x: 0.57, z: 0.84, w: 0.54, h: 0.41, angle: 0.45, paper: '#ebb253', ribbon: '#ab1522' },
  { x: 1.36, z: 0.72, w: 0.68, h: 0.59, angle: -0.22, paper: '#811224', ribbon: '#ffcf6c' },
  { x: 1.04, z: 1.32, w: 0.4, h: 0.32, angle: -0.41, paper: '#e8e4cf', ribbon: '#cea14a' },
  { x: 1.91, z: 0.84, w: 0.39, h: 0.35, angle: 0.28, paper: '#174b45', ribbon: '#ffc456' },
];
