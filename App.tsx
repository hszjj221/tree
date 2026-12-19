import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Music2, AudioLines, LoaderCircle } from 'lucide-react';
import Tree, { type TreeHandle } from './components/Tree';
import { readCard } from './card';
import Greeting from './components/Greeting';
import Controls from './components/Controls';
import GestureController from './components/GestureController';
import Album from './components/Album';
import Dialog from './components/Dialog';
import Postcard from './components/Postcard';
import { useMusic } from './hooks/useMusic';
import { SONG_TITLE } from './music/jingleBells';
import { useFullscreen } from './hooks/useFullscreen';
import type { SceneSnapshot } from './scene/engine';
import type { Photo, TreeSettings } from './types';
import '@fontsource/great-vibes/latin-400.css';
import './style.css';

type DialogState =
  | { type: 'photos'; selected: number | null }
  | { type: 'card'; scene: SceneSnapshot | 'pending' | 'error'; settings: TreeSettings };

export default function App() {
  const tree = useRef<TreeHandle>(null);
  const [initial] = useState(() => readCard(location.hash));
  const [settings, setSettings] = useState(initial.settings);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [wish, setWish] = useState(initial.wish);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [notice, setNotice] = useState('');
  const music = useMusic(setNotice);
  const musicLabel = (music.playing ? '暂停音乐' : '播放音乐') + '《' + SONG_TITLE + '》';
  const screen = useFullscreen(setNotice);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    function receiveCard() {
      const card = readCard(location.hash);
      setSettings(card.settings);
      setWish(card.wish);
      setDialog(null);
    }
    window.addEventListener('hashchange', receiveCard);
    return () => window.removeEventListener('hashchange', receiveCard);
  }, []);

  const change = useCallback((patch: Partial<TreeSettings>) => {
    setSettings(current => ({ ...current, ...patch }));
  }, []);
  const magic = useCallback(() => {
    setSettings(s => ({ ...s, scattered: !s.scattered }));
  }, []);
  const rotate = useCallback((angle: number) => tree.current?.rotate(angle), []);
  const openAlbum = (selected: number | null = null) => setDialog({ type: 'photos', selected });
  const close = () => setDialog(null);
  async function makeCard() {
    const pending: DialogState = { type: 'card', scene: 'pending', settings };
    setDialog(pending);
    let scene: SceneSnapshot | 'error';
    try {
      scene = await tree.current!.snapshot();
    } catch {
      scene = 'error';
    }
    // A slow capture must not reopen a dismissed dialog.
    setDialog(current => current === pending ? { ...pending, scene } : current);
  }

  return (
    <main>
      <Tree ref={tree} paused={dialog !== null} settings={settings} photos={photos} onMagic={magic} onPhoto={openAlbum} />
      <Greeting wish={wish} />
      <div className="utilities">
        <GestureController paused={dialog !== null} onChange={change} onMagic={magic} onRotate={rotate} />
        <button className="circle glass" aria-label={musicLabel}
          title={musicLabel} aria-pressed={music.playing} data-testid="music" onClick={music.toggle}>
          {music.playing ? <AudioLines /> : <Music2 />}
        </button>
        {screen.available && (
          <button className="circle glass" aria-label={screen.full ? '退出全屏' : '进入全屏'}
            title={screen.full ? '退出全屏' : '进入全屏'} onClick={screen.toggle}>
            {screen.full ? <Minimize /> : <Maximize />}
          </button>
        )}
      </div>
      <Controls settings={settings} onChange={change} photoCount={photos.length}
        onPhotos={() => openAlbum()} onCard={makeCard} />
      {dialog?.type === 'photos' && <Album photos={photos} onChange={setPhotos} selected={dialog.selected} onClose={close} />}
      {dialog?.type === 'card' && (
        <Dialog title="制作贺卡" onClose={close}>
          {dialog.scene === 'pending' ? <p className="card-loading" role="status"><LoaderCircle className="spin" />正在生成贺卡…</p>
            : dialog.scene === 'error' ? <>
              <p className="warning" role="alert">无法生成贺卡，请检查背景图是否加载完成。</p>
              <div className="actions"><button className="secondary" onClick={makeCard}>重试</button></div>
            </> : <Postcard settings={dialog.settings} scene={dialog.scene} wish={wish} onWish={setWish} onClose={close} />}
        </Dialog>
      )}
      <div className="status" role="status">{notice && <span className="glass">{notice}</span>}</div>
    </main>
  );
}
