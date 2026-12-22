// Everything phone-only lives here. The website's own files (repo root) don't know about Capacitor;
// they only talk to it through:
//   window.DI_APP          – { platform, version }, set before they load (the website leaves it undefined)
//   'di-session' event     – fired by auth.js on every login/logout → login copied to native storage
//   'di-refresh' event     – fired here when the app comes back → app.js reloads the open tab
import { Capacitor } from '@capacitor/core';

const SESSION_KEY = 'di_session';
const read = () => { try { return localStorage.getItem(SESSION_KEY); } catch { return null; } };

window.DI_APP = { platform: Capacitor.getPlatform(), version: __APP_VERSION__ };

export async function startNative() {
  if (!Capacitor.isNativePlatform()) return;
  const [{ Preferences }, { App }, { Browser }, { Share }] = await Promise.all([
    import('@capacitor/preferences'), import('@capacitor/app'), import('@capacitor/browser'), import('@capacitor/share'),
  ]);

  // Android's web view has no navigator.share, which the Share button on a profile uses.
  if (!navigator.share) {
    Object.defineProperty(navigator, 'share', { configurable: true, value: ({ title, url }) => Share.share({ title, url }) });
  }

  // Links to other sites open in an in-app browser sheet instead of replacing the app.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.defaultPrevented) return;
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch { return; }
    if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return;
    e.preventDefault();
    Browser.open({ url: url.href }).catch(() => {});
  }, true);

  // Android's back button: step back in the app; on the first screen, leave the app as other apps do.
  // (Without a listener Capacitor does nothing at all there.)
  App.addListener('backButton', ({ canGoBack }) => { if (canGoBack) history.back(); else App.minimizeApp(); });

  App.addListener('resume', () => window.dispatchEvent(new Event('di-refresh')));

  // localStorage is what the site reads; iOS may empty it, so a copy is kept in native storage.
  const { value } = await Preferences.get({ key: SESSION_KEY });
  if (value && !read()) { try { localStorage.setItem(SESSION_KEY, value); } catch {} }
  const mirror = () => {
    const now = read();
    (now ? Preferences.set({ key: SESSION_KEY, value: now }) : Preferences.remove({ key: SESSION_KEY })).catch(() => {});
  };
  window.addEventListener('di-session', mirror);
  if (read() && read() !== value) mirror();
}
