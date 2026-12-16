// The cashier screen's bell, made in the page: no sound file to load, none to go missing.
// A browser lets a page make sound only after a touch, so the screen asks for one tap.

type WithWebkit = Window & { webkitAudioContext?: typeof AudioContext };
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    const AC = window.AudioContext ?? (window as WithWebkit).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    return ctx;
  } catch {
    return null;
  }
}

/** Sound can be heard now. */
export const soundReady = () => ctx?.state === 'running';

/** Call from a tap: from then on the bell can ring by itself. */
export async function unlockSound(): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  if (c.state !== 'running') await c.resume().catch(() => undefined);
  return c.state === 'running';
}

function note(c: AudioContext, freq: number, at: number, dur: number, vol: number) {
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(vol, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  gain.connect(c.destination);
  // A bell is its note and a quieter one an octave up.
  for (const [mult, type] of [
    [1, 'triangle'],
    [2, 'sine'],
  ] as const) {
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.value = freq * mult;
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
}

/** Ring: three rising notes for a new order, two bright ones for a bill paid from a phone. */
export function ring(kind: 'order' | 'paid'): boolean {
  const c = audio();
  if (!c || c.state !== 'running') return false;
  const t = c.currentTime + 0.03;
  if (kind === 'order') {
    note(c, 880, t, 0.4, 0.4);
    note(c, 1108.73, t + 0.2, 0.4, 0.4);
    note(c, 1318.51, t + 0.4, 0.8, 0.4);
  } else {
    note(c, 1046.5, t, 0.22, 0.3);
    note(c, 1567.98, t + 0.16, 0.6, 0.3);
  }
  return true;
}
