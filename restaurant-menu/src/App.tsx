import { lazy, Suspense, useEffect, useState } from 'react';
import { DataProvider, useData } from './lib/store';
import { LangProvider } from './lib/i18n';
import { CartProvider } from './lib/cart';
import { TableProvider } from './lib/table';
import { AIProvider } from './lib/ai';
import { palette } from './lib/themes';
import Guest from './components/Guest';
import { CupArt } from './components/art';

const Admin = lazy(() => import('./admin/Admin'));
const Cashier = lazy(() => import('./cashier/Cashier'));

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
    for (const [k, v] of Object.entries(palette(brandColor, pageColor || '#f4ede3'))) r.setProperty(k, v);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', brandColor);
  }, [brandColor, pageColor]);
  useEffect(() => {
    const { ar, en } = data.settings.name;
    document.title = ar && en ? `${ar} · ${en}` : ar || en || document.title;
  }, [data.settings.name]);
  return null;
}

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-brand text-brand-ink">
      <CupArt className="w-28 opacity-80" />
    </div>
  );
}

function Shell() {
  const { ready } = useData();
  const hash = useHash();
  if (!ready) return <Loading />;
  return (
    <>
      <Theme />
      {hash === 'admin' ? (
        <Suspense fallback={<Loading />}>
          <Admin />
        </Suspense>
      ) : hash === 'cashier' ? (
        <Suspense fallback={<Loading />}>
          <Cashier />
        </Suspense>
      ) : (
        <Guest fullMenu={hash === 'menu'} bill={/^paid(-|$)/.test(hash) ? 'paid' : /^bill(-|$)/.test(hash) ? 'open' : null} />
      )}
    </>
  );
}

export default function App() {
  return (
    <DataProvider>
      <LangProvider>
        <CartProvider>
          <TableProvider>
            <AIProvider>
              <Shell />
            </AIProvider>
          </TableProvider>
        </CartProvider>
      </LangProvider>
    </DataProvider>
  );
}
