import { Camera, Images, Lightbulb, LightbulbOff, MoveHorizontal, Snowflake, Sparkles, TreePine } from 'lucide-react';
import { LIGHT_MODES, type LightMode, type TreeSettings } from '../types';

interface Props {
  settings: TreeSettings;
  onChange: (update: Partial<TreeSettings>) => void;
  onPhotos: () => void;
  onCard: () => void;
  photoCount: number;
}

function Palette({ mode }: { mode: LightMode }) {
  const [a, b, c] = LIGHT_MODES[mode].colors;
  return (
    <svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true" className="palette">
      <circle cx="13" cy="8.5" r="6.4" fill={a} />
      <circle cx="8.1" cy="16.8" r="6.4" fill={b} />
      <circle cx="17.9" cy="16.8" r="6.4" fill={c} />
    </svg>
  );
}

export default function Controls({ settings, onChange, onPhotos, onCard, photoCount }: Props) {
  const { lightsOn, colorMode, snowEnabled, scattered } = settings;
  const modes = Object.keys(LIGHT_MODES) as LightMode[];
  const colorName = LIGHT_MODES[colorMode].name;

  return (
    <footer className="toolbar">
      <p className="hint"><MoveHorizontal size={17} />拖动旋转<span>·</span>双击{scattered ? '聚合' : '散开'}</p>
      <div className="dock glass" role="group" aria-label="圣诞树设置">
        <button type="button" data-testid="light" aria-label={lightsOn ? '关闭灯光' : '开启灯光'}
          aria-pressed={lightsOn} onClick={() => onChange({ lightsOn: !lightsOn })}>
          {lightsOn ? <Lightbulb className="lit" /> : <LightbulbOff />}灯光
        </button>
        <button type="button" data-testid="mode" aria-label={'切换灯色，当前' + colorName}
          disabled={!lightsOn} title="切换灯色"
          onClick={() => onChange({ colorMode: modes[(modes.indexOf(colorMode) + 1) % modes.length] })}>
          <Palette mode={colorMode} />{colorName}
        </button>
        <i aria-hidden="true" />
        <button type="button" className="magic" data-testid="magic" onClick={() => onChange({ scattered: !scattered })}
          aria-label={scattered ? '聚合圣诞树' : '星光散开'} aria-pressed={scattered}>
          <span>{scattered ? <TreePine /> : <Sparkles />}</span>
          {scattered ? '聚合' : '散开'}
        </button>
        <i aria-hidden="true" />
        <button type="button" data-testid="snow" aria-pressed={snowEnabled} aria-label={snowEnabled ? '关闭飘雪' : '开启飘雪'}
          onClick={() => onChange({ snowEnabled: !snowEnabled })}>
          <Snowflake className={snowEnabled ? 'snowing' : ''} />飘雪
        </button>
        <button type="button" data-testid="photo" aria-label="管理照片" onClick={onPhotos}>
          <Images />照片{photoCount > 0 && <small>{photoCount}</small>}
        </button>
      </div>
      <button type="button" className="card-button glass" data-testid="save" aria-label="制作贺卡" onClick={onCard}>
        <Camera aria-hidden="true" size={19} /><span>制作贺卡</span>
      </button>
    </footer>
  );
}
