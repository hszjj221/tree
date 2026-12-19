import { useEffect, useRef, useState } from 'react';
import { createJingleBells, PHRASE_SECONDS } from '../music/jingleBells';

export function createMusicBox() {
  const context = new AudioContext();
  const output = context.createGain();
  output.gain.value = 0.24;
  output.connect(context.destination);
  const playPhrase = createJingleBells(context, output);
  let phrase = 0, next = 0;
  let timer: number | undefined;
  // Queue each phrase on the audio clock so animation frames cannot skew the beat.
  function schedule() {
    next = Math.max(next, context.currentTime + 0.02);
    while (next < context.currentTime + 0.6) {
      playPhrase(phrase++, next);
      next += PHRASE_SECONDS;
    }
  }
  return {
    async play() {
      await context.resume();
      if (context.state !== 'running' || timer !== undefined) return;
      schedule();
      timer = window.setInterval(schedule, 100);
    },
    pause() {
      clearInterval(timer);
      timer = undefined;
      void context.suspend();
    },
    close() {
      clearInterval(timer);
      void context.close();
    },
  };
}

export function useMusic(onError: (message: string) => void) {
  const box = useRef<ReturnType<typeof createMusicBox> | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => { box.current?.close(); box.current = null; }, []);
  useEffect(() => {
    const onVisibility = () => {
      if (!playing) return;
      if (document.hidden) box.current?.pause();
      else void box.current?.play().catch(() => setPlaying(false));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [playing]);
  const toggle = async () => {
    try {
      if (!box.current) box.current = createMusicBox();
      if (playing) box.current.pause();
      else await box.current.play();
      setPlaying(!playing);
    } catch {
      setPlaying(false);
      onError('浏览器未能播放音乐');
    }
  };
  return { playing, toggle };
}
