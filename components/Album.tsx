import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ImagePlus, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import Dialog from './Dialog';
import { MAX_PHOTOS } from '../scene/photos';
import type { Photo } from '../types';

async function loadPhoto(file: File): Promise<Photo> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('请选择照片文件');
  if (file.size > 20 * 1024 * 1024) throw new Error('单张照片请小于 20 MB');
  const image = new Image();
  const source = URL.createObjectURL(file);
  try {
    image.src = source;
    await image.decode();
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff4dd';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.src = canvas.toDataURL('image/jpeg', 0.91);
    await image.decode();
    return { id: ++lastId, image, url: image.src };
  } finally {
    URL.revokeObjectURL(source);
  }
}
let lastId = 0;

interface Props {
  photos: Photo[];
  selected: number | null;
  onChange: (photos: Photo[]) => void;
  onClose: () => void;
}

export default function Album({ photos, selected, onChange, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState(selected);
  const active = photos.find(photo => photo.id === activeId);

  async function add(files: File[]) {
    if (!files.length || busy) return;
    const limit = MAX_PHOTOS - photos.length;
    setError(files.length > limit ? '最多挂 8 张照片，已按剩余位置选取' : '');
    setBusy(true);
    const next = [...photos];
    for (const file of files.slice(0, limit)) {
      try {
        next.push(await loadPhoto(file));
        if (!mounted.current) return;
      } catch (error) {
        if (!mounted.current) return;
        setError(error instanceof Error && !(error instanceof DOMException) ? error.message : '有照片无法读取，请试试 JPG 或 PNG');
      }
    }
    onChange(next);
    setBusy(false);
  }

  return (
    <Dialog title={active ? '照片预览' : '照片挂饰'} onClose={onClose}>
      {active ? <>
        <img className="photo-preview" alt="选中的照片" src={active.url} />
        <div className="actions">
          <button className="secondary" onClick={() => setActiveId(null)}><ArrowLeft />全部照片</button>
          <button className="secondary remove" onClick={() => {
            onChange(photos.filter(p => p.id !== active.id));
            setActiveId(null);
            setError('');
          }}><Trash2 />摘下照片</button>
        </div>
      </> : <>
        <p className="helper">最多挂 8 张照片，点击树上的照片可以放大查看。</p>
        <input hidden type="file" multiple ref={input} accept="image/*" onChange={event => {
          void add(Array.from(event.target.files ?? []));
          event.target.value = '';
        }} />
        <div className={'album ' + (!photos.length ? 'empty' : '')}>
          {photos.map((photo, i) => (
            <button key={photo.id} className="thumb" aria-label={'查看照片 ' + (i + 1)} disabled={busy} onClick={() => setActiveId(photo.id)}>
              <img alt="" src={photo.url} />
            </button>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button className="add-photo" disabled={busy} onClick={() => input.current?.click()} aria-label="选择照片">
              {busy ? <LoaderCircle className="spin" /> : photos.length ? <Plus /> : <ImagePlus size={32} />}
              {!photos.length && <span>{busy ? '正在处理…' : '选择照片'}</span>}
            </button>
          )}
        </div>
        {error && <p className="warning" role="alert">{error}</p>}
        <p className="note">照片不上传，刷新或关闭页面后清空。</p>
        <button className="primary" onClick={onClose} disabled={busy}>
          {photos.length ? '回到圣诞树（' + photos.length + ' / ' + MAX_PHOTOS + '）' : '返回'}
        </button>
      </>}
    </Dialog>
  );
}
