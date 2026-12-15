import { lazy, Suspense, useEffect, useState } from 'react';
import { DataProvider, useData } from './lib/store';
import { LangProvider } from './lib/i18n';
import { CartProvider } from './lib/cart';
import { inkOn, mix } from './lib/format';
import Guest from './components/Guest';

const Admin = lazy(() => import('./admin/Admin'));

function useHash() {
  const read = () => location.hash.replace(/^#\/?/, '');
  const [hash, setHash] = useState(read);
  useEffect(() => {
    const on = () => setHash(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function Theme() {
  const { data } = useData();
  const { brandColor, pageColor } = data.settings;
  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty('--brand', brandColor);
    r.setProperty('--brand-ink', inkOn(brandColor));
    r.setProperty('--brand-soft', mix(brandColor, '#ffffff', 0.88));
    r.setProperty('--brand-line', mix(brandColor, '#ffffff', 0.75));
    r.setProperty('--page', pageColor || '#f3f2ee');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', brandColor);
  }, [brandColor, pageColor]);
  useEffect(() => {
    document.title = data.settings.name.ar || data.settings.name.en || document.title;
  }, [data.settings.name]);
  return null;
}

function Shell() {
  const { ready } = useData();
  const hash = useHash();
  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center bg-brand text-brand-ink">
        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/25">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-current" />
        </div>
      </div>
    );
  }
  return (
    <>
      <Theme />
      {hash === 'admin' ? (
        <Suspense fallback={<div className="min-h-dvh bg-page" />}>
          <Admin />
        </Suspense>
      ) : (
        <Guest fullMenu={hash === 'menu'} />
      )}
    </>
  );
}

export default function App() {
  return (
    <DataProvider>
      <LangProvider>
        <CartProvider>
          <Shell />
        </CartProvider>
      </LangProvider>
    </DataProvider>
  );
}
