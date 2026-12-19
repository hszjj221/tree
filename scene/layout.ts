// Coordinates are in tree units. The camera looks slightly down at the snow.
export const TILT = 0.13;
export const STAR_Y = 6.38;
export const TREE_HEIGHT = 6.81;
export const TAU = Math.PI * 2;

export function readInsets() {
  const style = getComputedStyle(document.documentElement);
  return {
    top: parseFloat(style.getPropertyValue('--safe-top')) || 0,
    bottom: parseFloat(style.getPropertyValue('--safe-bottom')) || 0,
  };
}

export function headingLayout(width: number, height: number, inset = 0) {
  const portrait = width / height <= 0.9;
  const size = portrait ? Math.min(width * 0.141, height * 0.074) : Math.min(width * 0.066, height * 0.116);
  const x = portrait ? width / 2 : width * 0.171;
  const y = portrait
    ? Math.max(inset + (height <= 740 ? 56 : 63) + size * 0.62, height * 0.131)
    : height * (height < 520 ? 0.236 : 0.205);
  return { portrait, size, x, y };
}

export function layout(width: number, height: number, insets = { top: 0, bottom: 0 }) {
  const heading = headingLayout(width, height, insets.top);
  const landscape = height <= 520 && !heading.portrait;
  const top = heading.portrait
    ? Math.max(height * 0.235, heading.y + heading.size * 0.79 + height * 0.038)
    : height * 0.071;
  const reserved = heading.portrait
    ? (height <= 740 ? 94 : 140) + insets.bottom
    : 124;
  const base = landscape ? height * 0.82 : Math.min(height * 0.794, height - reserved);
  const unit = Math.max(1, Math.min((base - top) / TREE_HEIGHT, width / 5.05));
  // Allow for the widest bauble, including its cap, while the cloud spins.
  const cloudScale = Math.min(1, Math.max(0, width / unit / 2 - 0.2) / 3.45);
  return { width, height, unit, base, cloudScale, center: width / 2 };
}

export type Layout = ReturnType<typeof layout>;

export interface Position { x: number; y: number; z: number }

export function project(p: Position, angle: number, view: Layout) {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const depth = p.z * cos - p.x * sin;
  return {
    x: view.center + (p.x * cos + p.z * sin) * view.unit,
    y: view.base - (p.y * Math.cos(TILT) - depth * Math.sin(TILT)) * view.unit,
    depth,
  };
}

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function radiusAt(y: number) {
  return 0.085 + 2.08 * Math.pow(Math.max(0, (6.09 - y) / 5.49), 0.86);
}

export function polar(r: number, y: number, angle: number): Position {
  return { x: r * Math.sin(angle), y, z: r * Math.cos(angle) };
}

export function mixPosition(a: Position, b: Position, amount: number, cloudScale: number): Position {
  return {
    x: a.x + (b.x * cloudScale - a.x) * amount,
    y: a.y + (b.y - a.y) * amount,
    z: a.z + (b.z * cloudScale - a.z) * amount,
  };
}

export interface Frame {
  angle: number;
  time: number;
  spread: number;
  view: Layout;
}
