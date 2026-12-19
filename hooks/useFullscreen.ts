import { useEffect, useState } from 'react';

export function useFullscreen(onError: (message: string) => void) {
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggle = async () => {
    try {
      if (full) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      onError('当前浏览器无法切换全屏');
    }
  };
  return { available: document.fullscreenEnabled, full, toggle };
}
