import type { DetailedHTMLProps, HTMLAttributes } from 'react';
// Thin, typed access to the Claude artifact runtime.
// Inside a Claude artifact `window.claude.use(name)` resolves a capability, or null.
// Anywhere else (a normal web host, tests) there is no `window.claude`: the app runs locally.

export interface DocSnap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
export interface DocRef {
  get(): Promise<DocSnap>;
  set(data: Record<string, unknown>): Promise<void>;
  onSnapshot(next: (s: DocSnap) => void, error?: (e: { code: string; message: string }) => void): () => void;
}
export interface Db {
  doc(path: string): DocRef;
}
export interface Assets {
  upload(blob: Blob): Promise<{ id: string; url: string }>;
}
export interface UserCap {
  isOwner(): Promise<boolean>;
}
export interface Downloads {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: 'saved' | 'delivered' }>;
}
/** What the platform says about sharing: who can open the page now. */
export interface ShareState {
  action: string;
  access?: 'owner' | 'users' | 'org' | 'public';
  label: string;
  description?: string;
  open: boolean;
  disabled?: string;
}
export interface UiCap {
  share(o: { at?: HTMLElement; change(s: ShareState | null): void }): Promise<{ set(p: { open: boolean }): Promise<void>; release(): void }>;
}
export interface ArtifactCap {
  publish(html: string): Promise<{ version: string }>;
}
export interface SampleTool {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  execute(input: Record<string, unknown>): unknown;
}
export interface SampleOptions {
  onText?: (u: { text: string; delta: string }) => void;
  signal?: AbortSignal;
  images?: Blob[];
  modelTier?: 'quick' | 'default' | 'complex';
  cache?: boolean;
  tools?: SampleTool[];
}
export interface SampleFn {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: SampleOptions): Promise<{ text: string; truncated: boolean }>;
  json<T = unknown>(input: string | { role: 'user' | 'assistant'; content: string }[], opts?: SampleOptions): Promise<T>;
  limits(): Promise<{ images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] } }>;
}

interface Runtime {
  use(name: string): Promise<unknown>;
}

const rt = (): Runtime | null => {
  if (!__CLOUD__) return null;
  const c = (globalThis as { claude?: Runtime }).claude;
  return c && typeof c.use === 'function' ? c : null;
};

/** True when the page runs as a Claude artifact. */
export const inClaude = () => rt() !== null;

/**
 * True on a site of the owner's own that guests reach from the internet: not Claude, and not
 * a computer on the café's own network. There the page keeps the staff entrance out of sight.
 */
export function publicSite(): boolean {
  if (inClaude()) return false;
  try {
    if (!/^https?:$/.test(location.protocol)) return false;
    const h = location.hostname;
    return !(h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h));
  } catch {
    return false;
  }
}

/** Resolve a capability; null when absent or on any failure. Never throws. */
export async function use<T>(name: 'db' | 'assets' | 'user' | 'artifact' | 'sample' | 'downloads' | 'ui'): Promise<T | null> {
  const r = rt();
  if (!r) return null;
  try {
    return ((await r.use(name)) as T) ?? null;
  } catch {
    return null;
  }
}

/** Error code from a rejected capability call ({code, message}). */
export const errCode = (e: unknown): string => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : 'error');

// The platform's own Share button, drawn where the page puts it (hidden when not offered).
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'claude-share': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
    }
  }
}
