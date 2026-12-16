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

const STAFF = 'offcafe.staff';
/** This device has opened the admin panel before, so it is one of the owner's: it gets the staff entrance. */
export function staffDevice(): boolean {
  try {
    return localStorage.getItem(STAFF) === '1';
  } catch {
    return false;
  }
}
export function markStaffDevice() {
  try {
    localStorage.setItem(STAFF, '1');
  } catch {
    /* storage blocked: the owner adds #admin to the link each time */
  }
}

export function pinIsDefault(legacy?: string) {
  return getPin(legacy) === DEFAULT_PIN;
}
