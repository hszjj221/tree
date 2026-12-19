import { useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react';
import { createExperience, type Experience, type SceneSnapshot, type SceneState } from '../scene/engine';

export interface TreeHandle {
  rotate: (radians: number) => void;
  snapshot: () => Promise<SceneSnapshot>;
}

interface Props extends SceneState {
  ref: Ref<TreeHandle>;
  onMagic: () => void;
  onPhoto: (id: number) => void;
}

export default function Tree({ ref, settings, photos, paused, onMagic, onPhoto }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLImageElement>(null);
  const scene = useRef<Experience | null>(null);
  const firstState = useRef({ settings, photos, paused });
  const drag = useRef<{ x: number; y: number; prev: number; at: number; velocity: number; id: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number; star: boolean } | null>(null);
  useEffect(() => {
    const experience = createExperience(container.current!, firstState.current);
    scene.current = experience;
    return () => {
      scene.current = null;
      experience.dispose();
    };
  }, []);
  useEffect(() => { scene.current?.update({ settings, photos, paused }); }, [settings, photos, paused]);
  useImperativeHandle(ref, () => ({
    rotate: radians => scene.current?.rotate(radians),
    snapshot: () => scene.current!.snapshot(background.current!),
  }), []);

  function pointerUp(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start?.id !== e.pointerId) return;
    drag.current = null;
    if (start.moved || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
      lastTap.current = null;
      scene.current?.rotate(0, e.timeStamp - start.at < 85 ? start.velocity : 0);
      return;
    }
    const hit = scene.current?.hitTest(e.clientX, e.clientY);
    if (typeof hit === 'number') {
      lastTap.current = null;
      return onPhoto(hit);
    }
    const last = lastTap.current;
    const doubleTap = last && e.timeStamp - last.time < 340 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 36;
    lastTap.current = doubleTap ? null : { x: e.clientX, y: e.clientY, time: e.timeStamp, star: hit === 'star' };
    // The first tap on the star already ran the action.
    if (doubleTap ? !last.star : hit === 'star') onMagic();
  }

  return (
    <>
      <picture>
        {/* WebKit can fetch a detached img's src before React attaches it to the picture. */}
        <source media="(max-aspect-ratio: 9/10)" srcSet={import.meta.env.BASE_URL + 'art/alpine-night-mobile.webp'} />
        <source srcSet={import.meta.env.BASE_URL + 'art/alpine-night.webp'} />
        <img className="landscape" alt="" ref={background} fetchPriority="high" />
      </picture>
      <div className="scene" ref={container} role="group" tabIndex={0}
        aria-label="互动圣诞树。左右拖动或按方向键旋转，双击或按空格切换星光聚散。"
        onKeyDown={e => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            scene.current?.rotate(e.key === 'ArrowLeft' ? -0.19 : 0.19);
          } else if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (!e.repeat) onMagic();
          }
        }}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, prev: e.clientX, at: e.timeStamp, velocity: 0, id: e.pointerId, moved: false };
          scene.current?.rotate(0);
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (start && e.pointerId === start.id) {
            if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 6) return;
            start.moved = true;
            const dx = (e.clientX - start.prev) / Math.min(208, e.currentTarget.clientWidth * 0.33);
            scene.current?.rotate(dx);
            start.velocity = dx * 1000 / Math.max(10, e.timeStamp - start.at);
            start.prev = e.clientX;
            start.at = e.timeStamp;
          } else if (e.pointerType === 'mouse') {
            e.currentTarget.style.cursor = scene.current?.hitTest(e.clientX, e.clientY) != null ? 'pointer' : '';
          }
        }}
        onPointerUp={pointerUp}
        onPointerCancel={() => { drag.current = null; }}
      />
    </>
  );
}
