import type { GestureRecognizerResult } from '@mediapipe/tasks-vision';

export type HandSignal = 'Open_Palm' | 'Closed_Fist' | 'Victory' | 'None';

export type Detection = Pick<GestureRecognizerResult, 'gestures' | 'landmarks'>;

export const HAND_LABELS: Record<HandSignal, string> = {
  Open_Palm: '张掌 · 飘雪',
  Closed_Fist: '握拳 · 停雪',
  Victory: '比 V · 聚散',
  None: '等待手势',
};

// Require a consistent pose before triggering a command. A held V must not
// toggle repeatedly, even if a frame or two is missing during inference.
export function trackHand() {
  let active: HandSignal = 'None';
  let candidate: HandSignal = 'None';
  let count = 0;
  let lastX: number | undefined;
  return (result: Detection) => {
    const category = result.gestures[0]?.[0];
    const key = category?.categoryName;
    const next = category?.score >= 0.5 && (key === 'Open_Palm' || key === 'Closed_Fist' || key === 'Victory') ? key : 'None';
    count = next === candidate ? count + 1 : 1;
    candidate = next;
    const changed = count >= 3 && active !== next;
    if (changed) active = next;

    const x = result.landmarks[0]?.[9]?.x;
    let angle = 0;
    if (active === 'Open_Palm' && next === active && x != null) {
      const dx = (lastX ?? x) - x;
      if (Math.abs(dx) > 0.009 && Math.abs(dx) < 0.25) angle = dx * 4.6;
      if (lastX === undefined || Math.abs(dx) > 0.009) lastX = x;
    } else {
      lastX = undefined;
    }
    return { active, changed, angle };
  };
}
