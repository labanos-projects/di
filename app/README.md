# DI app for iPhone and Android

The apps are the website (repo root) wrapped with **Capacitor 9**, the same way as Cellar. There is **no second copy of
the UI**: `vite.config.js` reads the script list and styles from the root `index.html` and bundles those files with React and
compiled Tailwind. Change the website's files and the next app build has the change. The website itself still has no build step.

App id `dk.labanos.di` (both stores), name on the phone **DI**, portrait, iPhone only (no iPad layout).

| What | How |
|---|---|
| Phone-only code | `src/native.js` (login kept in native storage, share sheet, Android back button, outside links, refresh on resume) |
| Phone-only styling | `src/app.css` (space for the clock and home bar, sticky header) |
| How the site knows | `window.DI_APP` → `IN_APP` in `constants.js`; events `di-session` (site → app) and `di-refresh` (app → site) |
| API | absolute URL in `constants.js`, bearer token, CORS open |
| Icons and splash | `icons/golfer.svg` (traced from the logo) → `python3 icons/make.py` |
| Admin pages | bundled too (My account → Admin); `vite.config.js` makes copies of the three pages. CSV downloads only on the website |

## Run it on a Mac

Needs Node 24+, and Xcode or Android Studio.

```sh
cd app
npm install
npm run ios        # build → copy into the Xcode project → open Xcode, press ▶
npm run android    # the same with Android Studio
npm run dev        # just the web part, in a browser
```

## Send a build to testers

1. Raise `version` in `package.json` (and `MARKETING_VERSION` in Xcode, only used for local builds).
2. GitHub → Actions → **iOS build → TestFlight** or **Android build → Google Play** → Run workflow
   (or push a tag `ios-v0.1.0` / `android-v0.1.0`). Build number = run number + 100.

The secrets each one needs are listed at the top of its workflow file; they have the same names as Cellar's.
Pull requests that touch the app or the website's scripts get an unsigned build check of both.

**A website change reaches the apps only with a new build.** The API is shared, so keep it working for older app versions.

## Store facts

- Privacy policy: `https://di.labanos.dk/privacy.html` · account deletion: `https://di.labanos.dk/delete-account.html`
- Play Store icon: `icons/play-store-512.png`
- The team shop sells physical goods, billed outside the app, so no in-app purchase is involved.
- App Review needs a login to test with: a demo player on no roster, so it stays out of the standings.
