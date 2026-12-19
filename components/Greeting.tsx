import { useEffect, useRef } from 'react';
import { headingLayout, readInsets } from '../scene/layout';
import { letters } from '../card';

// Use the same lettering on the live scene and the downloaded card.
export function drawGreeting(ctx: CanvasRenderingContext2D, heading: ReturnType<typeof headingLayout>, wish: string) {
  const { portrait, size: fontSize, x, y } = heading;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(fontSize, fontSize);
  ctx.textAlign = 'center';
  const ink = ctx.createLinearGradient(0, -0.98, 0, 0.92);
  ink.addColorStop(0, '#fff1c0');
  ink.addColorStop(0.52, '#fff4cf');
  ink.addColorStop(1, '#edbb66');
  ctx.fillStyle = ink;
  ctx.shadowColor = 'rgba(234, 158, 49, 0.38)';
  ctx.shadowBlur = 15;
  ctx.font = '100px "Great Vibes", cursive';
  const text = (value: string, x: number, y: number, max: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.01, 0.01);
    ctx.fillText(value, 0, 0, max * 100);
    ctx.restore();
  };
  function sparkle(x: number, y: number, r: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.1, -0.12 * r, r * 0.72, 0);
    ctx.quadraticCurveTo(r * 0.1, r * 0.12, 0, r);
    ctx.quadraticCurveTo(-r * 0.1, r * 0.12, -r * 0.72, 0);
    ctx.quadraticCurveTo(-r * 0.1, -r * 0.12, 0, -r);
    ctx.fill();
    ctx.restore();
  }
  if (portrait) {
    text('Merry Christmas', 0, 0.22, 5.9);
    sparkle(-3.07, -0.18, 0.13);
    sparkle(3.02, -0.17, 0.11);
  } else {
    ctx.save();
    ctx.rotate(-0.088);
    text('Merry', -0.21, -0.13, 2.68);
    text('Christmas', 0.06, 0.68, 3.79);
    sparkle(1.21, -0.48, 0.133);
    sparkle(1.38, -0.61, 0.061);
    sparkle(-1.54, -0.21, 0.066);
    sparkle(1.91, 0.25, 0.068);
    ctx.restore();
  }
  ctx.translate(0, portrait ? 0.79 : 1.15);
  ctx.shadowBlur = 5;
  const size = Math.min(portrait ? 0.255 : 0.224, Math.max(portrait ? 0.196 : 0.154, 13 / fontSize));
  ctx.font = '500 ' + size * 100 + 'px "Songti SC", "STSong", "Noto Serif CJK SC", serif';
  ctx.fillStyle = '#ffe7b3';
  const chars = letters(wish);
  const space = Math.min((portrait ? 4.5 : 3.06) / chars.length, size * (chars.length > 8 ? 1.21 : 1.56));
  chars.forEach((char, i) => text(char, (i - (chars.length - 1) / 2) * space, 0, space));
  ctx.translate(0, -size * 0.36);
  for (const sign of [-1, 1]) {
    const start = sign * (space * chars.length / 2 + 0.107);
    const end = start + sign * (portrait ? 0.74 : 0.57);
    sparkle(start, 0, portrait ? 0.072 : 0.043);
    const stroke = ctx.createLinearGradient(start, 0, end, 0);
    stroke.addColorStop(0, '#eab86fe6');
    stroke.addColorStop(1, '#eab86f00');
    ctx.fillStyle = stroke;
    ctx.fillRect(start, -0.005, end - start, 0.01);
    ctx.fillStyle = ink;
  }
  ctx.restore();
}

export default function Greeting({ wish }: { wish: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    let disposed = false;
    function paint() {
      if (disposed) return;
      const ratio = Math.min(window.devicePixelRatio, 2);
      const { clientWidth: width, clientHeight: height } = el;
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      const ctx = el.getContext('2d')!;
      ctx.scale(ratio, ratio);
      drawGreeting(ctx, headingLayout(width, height, readInsets().top), wish);
    }
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    window.addEventListener('resize', paint);
    void document.fonts.load('100px "Great Vibes"').then(paint, paint);
    return () => {
      disposed = true;
      observer.disconnect();
      window.removeEventListener('resize', paint);
    };
  }, [wish]);
  return (
    <h1 className="greeting">
      <span className="sr-only" lang="en">Merry Christmas</span><span className="sr-only">{wish}</span>
      <canvas ref={canvas} aria-hidden="true" />
    </h1>
  );
}
