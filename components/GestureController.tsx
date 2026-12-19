import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, Hand, LoaderCircle, X } from 'lucide-react';
import type { TreeSettings } from '../types';
import { HAND_LABELS, trackHand, type Detection, type HandSignal } from '../hooks/gesture';
import { loadRecognizer, type Recognizer } from '../hooks/vision';

type Status = 'off' | 'camera' | 'loading' | 'active' | 'error';

interface Props {
  paused: boolean;
  onChange: (patch: Partial<TreeSettings>) => void;
  onMagic: () => void;
  onRotate: (radians: number) => void;
}

function drawHand(canvas: HTMLCanvasElement, { landmarks }: Detection) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const hand = landmarks[0];
  if (!hand || hand.length < 21) return;
  ctx.strokeStyle = '#ffdb8b';
  ctx.fillStyle = '#fffbe4';
  ctx.lineWidth = 2.4;
  for (const path of [[0,1,2,3,4], [0,5,6,7,8], [5,9,10,11,12], [9,13,14,15,16], [13,17,18,19,20], [17,0]]) {
    ctx.beginPath();
    for (const i of path) ctx.lineTo(hand[i].x * canvas.width, hand[i].y * canvas.height);
    ctx.stroke();
  }
  for (const p of hand) {
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, 3.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return '未获得摄像头权限，请在浏览器设置中允许访问。';
    if (error.name === 'NotFoundError') return '没有找到摄像头，可以使用下方按钮操作。';
    if (error.name === 'NotReadableError') return '摄像头正被占用，请关闭其他相机应用后重试。';
  }
  return '无法打开摄像头，请检查设备后重试。';
}

export default function GestureController({ paused, onChange, onMagic, onRotate }: Props) {
  const [status, setStatus] = useState<Status>('off');
  const [error, setError] = useState('');
  const [pose, setPose] = useState<HandSignal>('None');
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  const session = useRef<AbortController | null>(null);
  const stop = useCallback(() => {
    session.current?.abort();
    session.current = null;
    setStatus('off');
    setPose('None');
  }, []);
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stop);
    return () => {
      session.current?.abort();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', stop);
    };
  }, [stop]);

  async function enable() {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('手势控制需要支持摄像头的浏览器，请使用 HTTPS 或 localhost 打开。');
      setStatus('error');
      return;
    }
    setStatus('camera');
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    const track = trackHand();
    const video = videoRef.current!;
    let animation = 0, lastTime = -1, lastRun = -Infinity;
    let model: Recognizer | undefined;
    let stream: MediaStream | undefined;
    const fail = (message: string) => {
      if (signal.aborted) return;
      stop();
      setError(message);
      setStatus('error');
    };
    signal.addEventListener('abort', () => {
      cancelAnimationFrame(animation);
      model?.close();
      stream?.getTracks().forEach(t => t.stop());
      video.srcObject = null;
    }, { once: true });

    async function predict(timestamp: number) {
      if (signal.aborted || !model) return;
      if (!pausedRef.current && timestamp - lastRun >= 68 && video.readyState >= 2 && video.currentTime !== lastTime) {
        lastRun = timestamp;
        lastTime = video.currentTime;
        try {
          const result = await model.detect(video, timestamp);
          if (signal.aborted) return;
          if (pausedRef.current) { animation = requestAnimationFrame(predict); return; }
          if (overlay.current) drawHand(overlay.current, result);
          const { changed, active, angle } = track(result);
          if (changed) {
            setPose(active);
            if (active === 'Open_Palm' || active === 'Closed_Fist') onChange({ snowEnabled: active === 'Open_Palm' });
            if (active === 'Victory') onMagic();
          }
          if (angle) onRotate(angle);
        } catch {
          fail('手势识别中断，请重试。');
          return;
        }
      }
      animation = requestAnimationFrame(predict);
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 320, height: 240, frameRate: { ideal: 20 } }, audio: false,
      });
      if (signal.aborted) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => fail('摄像头已断开。'), { signal });
      video.srcObject = stream;
      await video.play();
    } catch (error) {
      fail(cameraError(error));
      return;
    }
    if (signal.aborted) return;
    setStatus('loading');
    try {
      model = await loadRecognizer(signal);
      if (signal.aborted) return model.close();
      setStatus('active');
      animation = requestAnimationFrame(predict);
    } catch {
      fail('手势模型加载失败，请检查网络或浏览器的图形加速设置。');
    }
  }

  const busy = status === 'loading' || status === 'camera';
  const active = busy || status === 'active';
  return (
    <div className="gestures">
      <button type="button" className="gesture-button glass" data-testid="gesture" aria-pressed={active}
        onClick={active ? stop : enable} aria-label={active ? '关闭手势控制' : '开启手势控制'}>
        {busy ? <LoaderCircle className="spin" /> : <Hand />}<span>{active ? '关闭手势' : '手势控制'}</span>
      </button>
      <div className="gesture-panel glass" hidden={status === 'off'}>
        <button type="button" aria-label="关闭相机面板" className="close" onClick={stop}><X /></button>
        <div className="monitor" hidden={status === 'error' || status === 'camera'}>
          <video autoPlay playsInline muted ref={videoRef} />
          <canvas ref={overlay} width="320" height="240" />
        </div>
        {status === 'error' ? <>
          <strong><CameraOff size={17} />手势控制不可用</strong>
          <p role="alert">{error}</p>
          <button type="button" className="secondary" onClick={enable}>重试</button>
        </> : <>
          <strong role="status">{status === 'camera' ? '请允许使用摄像头' : busy ? '正在加载手势模型…' : HAND_LABELS[pose]}</strong>
          <p>张掌飘雪，握拳停雪<br />移动手掌旋转，比 V 聚散</p>
          <small>画面只在本机识别</small>
        </>}
      </div>
    </div>
  );
}
