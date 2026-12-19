import { expect, test } from '@playwright/test';
import { headingLayout, layout, polar, project, STAR_Y, TAU, TILT } from '../scene/layout';
import { createModel } from '../scene/model';
import { trackHand, type Detection } from '../hooks/gesture';

test('the model reproduces the same branches, ornaments and light positions', () => {
  const first = createModel();
  expect(first).toEqual(createModel());
  expect(first.boughs.length).toBeGreaterThan(200);
  expect(first.bulbs.length).toBeGreaterThan(500);
  for (const item of first.baubles) {
    expect(item.from.y).toBeGreaterThan(0);
    expect(item.from.y).toBeLessThan(STAR_Y);
  }
});

test('camera projection and mobile framing stay in sync', () => {
  for (const [w, h] of [[320, 568], [375, 667], [393, 852], [844, 390], [768, 1024], [1366, 768], [2560, 1440]]) {
    const view = layout(w, h);
    expect((3.45 * view.cloudScale + 0.16) * view.unit).toBeLessThan(w / 2);
    const star = project(polar(0, STAR_Y, 0), 0, view);
    expect(star.y - view.unit * 0.44).toBeGreaterThan(0);
    expect(view.center - 2.38 * view.unit).toBeGreaterThan(0);
    expect(view.base + 1.5 * Math.sin(TILT) * view.unit).toBeLessThan(h - (h < 520 ? 0 : 90));
    const p = project(polar(1, 3, 0), TAU / 4, view);
    expect(p.x).toBeCloseTo(view.center + view.unit);
    expect(p.depth).toBeCloseTo(0);
  }
});

function sample(name: string, x = 0.5, score = 0.98): Detection {
  const point = { x, y: 0.4, z: 0, visibility: 1 };
  return {
    gestures: [[{ categoryName: name, score, index: 0, displayName: '' }]],
    landmarks: [Array(21).fill(point)],
  };
}

test('gesture debounce ignores tremor and releases stale detections', () => {
  const track = trackHand();
  const v = sample('Victory');
  expect(track(v).changed).toBe(false);
  expect(track(v).changed).toBe(false);
  expect(track(v)).toMatchObject({ changed: true, active: 'Victory' });
  expect(track({ gestures: [[]], landmarks: [] }).changed).toBe(false);
  for (let i = 0; i < 12; i++) expect(track(v).changed).toBe(false);
  const low = sample('Open_Palm', 0.5, 0.15);
  track(low);
  track(low);
  expect(track(low)).toMatchObject({ changed: true, active: 'None' });
  const palm = sample('Open_Palm');
  track(palm);
  track(palm);
  expect(track(palm)).toMatchObject({ active: 'Open_Palm', angle: 0 });
  expect(track(sample('Open_Palm', 0.502)).angle).toBe(0);
  expect(track(sample('Open_Palm', 0.38)).angle).toBeGreaterThan(0);
  const fist = sample('Closed_Fist');
  track(fist);
  track(fist);
  expect(track(fist)).toMatchObject({ changed: true, active: 'Closed_Fist', angle: 0 });
});

test('portrait headings clear camera controls and the top of the tree even with a notch', () => {
  for (const [w, h, top] of [[320, 568, 0], [393, 852, 59], [430, 932, 56], [768, 1024, 24], [1024, 1366, 24]]) {
    const header = headingLayout(w, h, top);
    const view = layout(w, h, { top, bottom: 34 });
    const star = project(polar(0, STAR_Y, 0), 0, view);
    expect(header.y - header.size * 0.59).toBeGreaterThan(top + 50);
    expect(star.y - view.unit * 0.44).toBeGreaterThan(header.y + header.size * 0.79 + 16);
  }
});
