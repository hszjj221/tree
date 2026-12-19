import { useEffect, useRef, useState } from 'react';
import { Check, Download, Link2, Share2 } from 'lucide-react';
import { drawGreeting } from './Greeting';
import { cardURL, DEFAULT_WISH, letters, limitWish, MAX_WISH_LENGTH } from '../card';
import type { SceneSnapshot } from '../scene/engine';
import type { TreeSettings } from '../types';

const FILENAME = 'Merry-Christmas.png';

function supportsImageSharing() {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({
      files: [new File([''], FILENAME, { type: 'image/png' })],
    }) === true;
  } catch {
    return false;
  }
}

interface Props {
  scene: SceneSnapshot;
  settings: TreeSettings;
  wish: string;
  onClose: () => void;
  onWish: (wish: string) => void;
}

export default function Postcard({ scene, settings, wish, onClose, onWish }: Props) {
  const [draft, setDraft] = useState(wish);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [error, setError] = useState('');
  const [canShare] = useState(supportsImageSharing);
  const [prepared, setPrepared] = useState<{ greeting: string; file: File } | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const greeting = limitWish(draft).trim() || DEFAULT_WISH;
  const image = prepared?.greeting === greeting ? prepared.file : null;
  const url = cardURL(location.href, greeting, settings);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied('copied');
      onWish(greeting);
    } catch {
      setCopied('manual');
    }
  }
  useEffect(() => {
    const ctx = preview.current!.getContext('2d')!;
    let disposed = false, timer: number | undefined;
    function paint() {
      if (disposed) return;
      ctx.drawImage(scene.canvas, 0, 0);
      ctx.save();
      ctx.scale(scene.ratio, scene.ratio);
      drawGreeting(ctx, scene.heading, greeting);
      ctx.restore();
      // Native sharing needs a file within the tap event. Wait for a break
      // in typing before encoding the latest preview on compatible devices.
      if (canShare) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => ctx.canvas.toBlob(blob => {
          if (disposed || !blob) return;
          setPrepared({ greeting, file: new File([blob], FILENAME, { type: 'image/png' }) });
        }), 180);
      }
    }
    paint();
    if (document.fonts.status === 'loading') void document.fonts.ready.then(paint);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [scene, greeting, canShare]);

  async function shareImage() {
    if (!image) return;
    setError('');
    try {
      await navigator.share({ files: [image] });
      onWish(greeting);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('无法打开分享面板，请先保存图片。');
    }
  }

  function download() {
    function save(blob: Blob | null) {
      if (!preview.current) return;
      if (!blob) return setError('无法保存图片，请重试');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = FILENAME;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      onWish(greeting);
      onClose();
    }
    if (image) save(image);
    else preview.current?.toBlob(save);
  }

  return (
    <>
      <canvas className="card-preview" aria-label="贺卡预览" ref={preview} width={scene.canvas.width} height={scene.canvas.height} />
      <div className="wish">
        <label htmlFor="wish">写一句祝福</label>
        <span>{letters(draft).length} / {MAX_WISH_LENGTH}</span>
        <input id="wish" type="text" autoComplete="off" value={draft} placeholder={DEFAULT_WISH}
          onCompositionEnd={e => setDraft(limitWish(e.currentTarget.value))}
          onChange={e => {
            setCopied('idle');
            setError('');
            const value = e.target.value;
            setDraft((e.nativeEvent as InputEvent).isComposing ? value : limitWish(value));
          }} />
      </div>
      {error && <p className="warning" role="alert">{error}</p>}
      <div className="actions">
        <button className="secondary" onClick={() => { onWish(greeting); onClose(); }}>应用祝福</button>
        <button className="primary" onClick={download}><Download />保存图片</button>
      </div>
      <div className="share">
        <div className="share-actions">
          {canShare && <button disabled={!image} onClick={shareImage}><Share2 />分享图片</button>}
          <button onClick={copy}>{copied === 'copied' ? <Check /> : <Link2 />}
            {copied === 'copied' ? '链接已复制' : '复制祝福链接'}
          </button>
        </div>
        {copied === 'manual' && <input readOnly aria-label="手动复制祝福链接" value={url} onFocus={e => e.target.select()} />}
        <p className="note" role="status">{copied !== 'idle' && local ? '当前为本地地址，仅供本机预览。' :
          '链接只含祝福和场景设置，不含照片。'}</p>
      </div>
    </>
  );
}
