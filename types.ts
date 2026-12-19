export const LIGHT_MODES = {
  gold: { name: '暖白', colors: ['#ff932b', '#ffe19b', '#ffb347', '#ffd070'] },
  ice: { name: '冰蓝', colors: ['#80dcff', '#c2edff', '#a7adff', '#58c8ff'] },
  multi: { name: '多彩', colors: ['#ff4946', '#ffcd48', '#52e5bf', '#6ea3ff'] },
} as const;

export type LightMode = keyof typeof LIGHT_MODES;

export interface TreeSettings {
  lightsOn: boolean;
  colorMode: LightMode;
  snowEnabled: boolean;
  scattered: boolean;
}

export const DEFAULT_SETTINGS: TreeSettings = {
  lightsOn: true,
  colorMode: 'gold',
  snowEnabled: true,
  scattered: false,
};

export interface Photo {
  image: HTMLImageElement;
  id: number;
  url: string;
}
