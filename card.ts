import { DEFAULT_SETTINGS, LIGHT_MODES, type LightMode, type TreeSettings } from './types';

export const DEFAULT_WISH = '愿你平安喜乐';
export const MAX_WISH_LENGTH = 12;
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh') : undefined;

export function letters(text: string) {
  return segmenter ? Array.from(segmenter.segment(text), s => s.segment) : Array.from(text);
}

export function limitWish(text: string) {
  return letters(text.slice(0, 256).replace(/[\r\n\t]+/g, ' ')).slice(0, MAX_WISH_LENGTH).join('');
}

// Only serialize these public greeting fields. Photos, media permissions and
// unrelated parameters from the current page must never be copied into a link.
export function cardURL(page: string, wish: string, settings: TreeSettings) {
  const url = new URL(page);
  url.search = '';
  url.hash = new URLSearchParams({
    wish: limitWish(wish).trim() || DEFAULT_WISH,
    color: settings.colorMode,
    lights: settings.lightsOn ? '1' : '0',
    snow: settings.snowEnabled ? '1' : '0',
    stars: settings.scattered ? '1' : '0',
  }).toString();
  return url.href;
}

export function readCard(hash: string) {
  const params = new URLSearchParams(hash.slice(1, 4097));
  const color = params.get('color');
  return {
    wish: limitWish(params.get('wish') ?? '').trim() || DEFAULT_WISH,
    settings: {
      colorMode: color && Object.hasOwn(LIGHT_MODES, color) ? color as LightMode : DEFAULT_SETTINGS.colorMode,
      lightsOn: params.get('lights') !== '0',
      snowEnabled: params.get('snow') !== '0',
      scattered: params.get('stars') === '1',
    },
  };
}
