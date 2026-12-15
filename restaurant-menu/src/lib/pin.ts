// The admin PIN locks the panel on a shared iPad. It is kept on each device only,
// never in the menu, so it is never published to guests.
const KEY = 'offcafe.pin';
export const DEFAULT_PIN = '1234';

export function getPin(legacy?: string): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v && /^\d{4,8}$/.test(v)) return v;
  } catch {
    /* storage blocked: fall back */
  }
  return legacy && /^\d{4,8}$/.test(legacy) ? legacy : DEFAULT_PIN;
}

export function setPin(pin: string): boolean {
  if (!/^\d{4,8}$/.test(pin)) return false;
  try {
    localStorage.setItem(KEY, pin);
    return true;
  } catch {
    return false;
  }
}

export function pinIsDefault(legacy?: string) {
  return getPin(legacy) === DEFAULT_PIN;
}
