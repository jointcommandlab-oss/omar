import type { L } from '../types';
import { hexToRgb, inkOn, mix } from './format';

/** Ready-made colour pairs for the café: main colour + page colour. */
export const THEMES: { id: string; name: L; brand: string; page: string }[] = [
  { id: 'burgundy-beige', name: { ar: 'عنابي وبيج', en: 'Burgundy & beige' }, brand: '#6e1a2c', page: '#f4ede3' },
  { id: 'burgundy-white', name: { ar: 'عنابي وأبيض', en: 'Burgundy & white' }, brand: '#7a1f33', page: '#fbf8f4' },
  { id: 'wine-cream', name: { ar: 'نبيذي داكن وكريمي', en: 'Deep wine & cream' }, brand: '#4a1220', page: '#efe4d5' },
  { id: 'beige-white', name: { ar: 'بيج وأبيض', en: 'Beige & white' }, brand: '#8b6a4e', page: '#fdfaf5' },
  { id: 'mocha-sand', name: { ar: 'موكا ورملي', en: 'Mocha & sand' }, brand: '#5a3c2c', page: '#f2e9de' },
  { id: 'rose-blush', name: { ar: 'عنابي وردي', en: 'Rose burgundy' }, brand: '#9a2f45', page: '#fbf1ee' },
];

/** Every colour the app uses, derived from the two the owner picks: each as a hex and as "r g b" channels. */
export function palette(brand: string, page: string) {
  const hex: Record<string, string> = {
    brand,
    'brand-ink': inkOn(brand),
    'brand-soft': mix(brand, page, 0.87),
    'brand-line': mix(brand, page, 0.72),
    'brand-deep': mix(brand, '#000000', 0.3),
    page,
    sand: mix(page, '#8b6a4e', 0.13),
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(hex)) {
    out[`--${k}`] = v;
    out[`--${k}-rgb`] = hexToRgb(v).join(' ');
  }
  return out;
}
