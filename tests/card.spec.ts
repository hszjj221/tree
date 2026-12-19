import { test, expect } from '@playwright/test';
import { DEFAULT_WISH, letters, limitWish, readCard } from '../card';
import { DEFAULT_SETTINGS } from '../types';

test('unrecognized URL fields and invalid colors fall back safely', () => {
  const bad = readCard('#wish=%20&color=__proto__&camera=1&music=1&lights=other');
  expect(bad).toEqual({ settings: DEFAULT_SETTINGS, wish: DEFAULT_WISH });
  expect(readCard('#color=constructor').settings.colorMode).toBe(DEFAULT_SETTINGS.colorMode);
});

test('the display limit keeps emoji clusters intact', () => {
  const greeting = '圣诞快乐👨‍👩‍👧‍👦与你共度每一夜❄️';
  expect(letters(greeting)).toHaveLength(13);
  expect(limitWish(greeting)).toBe('圣诞快乐👨‍👩‍👧‍👦与你共度每一夜');
  expect(limitWish('平安\r\n喜乐')).toBe('平安 喜乐');
});
