<img src="assets/icon.svg" width="64" height="64" alt="">

# CloneAcademy

A Khan Academy client with one UI and two shells. The React app in `src/renderer` is the only interface. The desktop app (Electron) and the Android app (a WebView) both load that same page, so a fix lands on both at once.

Sign in to your real Khan Academy account, then browse courses, watch videos, read articles and practice exercises. Progress, points and answers count on your Khan account.

## Run it

From source:

```sh
bun install
bun dev        # opens the app with hot reload
```

As a real app: download `CloneAcademy-<version>-arm64.zip` from [Releases](https://github.com/Heinrich-XIAO/cloneacademy/releases), unzip it and move `CloneAcademy.app` to `/Applications`. The app is unsigned, so open it the first time with right-click → **Open**. To build the zip yourself, run `bun run dist` (output goes to `release/`).

## Android

The Android app is a thin WebView around the same UI.

### Install

Download `CloneAcademy-<version>.apk` from [Releases](https://github.com/Heinrich-XIAO/cloneacademy/releases) and open it. Android asks you to allow installs from that source the first time.

### Updates with Obtainium

[**Add CloneAcademy to Obtainium**](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/Heinrich-XIAO/cloneacademy)

or, inside Obtainium: **Add App** → paste `https://github.com/Heinrich-XIAO/cloneacademy` → **Add**.

- It reads the release tag as the version and picks the `.apk` asset, so each release is offered as an update.
- The signing key never changes, so the update installs over your existing copy.
- Android still shows the installer. Obtainium adds the file and the notification; you tap **Update**.

The Android app has no updater of its own. Obtainium does that job.

### Build it yourself

You need JDK 17, the Android SDK and [bun](https://bun.sh).

```sh
bun install
cd android && ./gradlew assembleRelease
```

The Gradle build runs `bun run build` first to make the UI, unless you pass `-PskipRendererBuild=true`. The APK lands in `android/app/build/outputs/apk/release/`. Without the release signing variables (`ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`), the build signs with the debug key. That APK installs, but it cannot update a copy signed with the release key.

### How it works

- **The shell.** `MainActivity` and `NativeBridge`, in `android/app/src/main/java/app/cloneacademy/mobile/`, are the whole Android app. They contain no markup or CSS.
- **The page.** The build copies the same `out/renderer` that Electron loads into the APK. `WebViewAssetLoader` serves it from `https://appassets.androidplatform.net/assets/renderer/index.html`. No server runs on the phone.
- **Khan requests.** Both platforms build them in `src/shared/khan/client.ts`. Only the HTTP transport differs. Electron sends requests through its signed-in session. Android sends them with `HttpURLConnection` and keeps cookies in `CookieManager`. The page reaches the native side only through the bridge methods `request`, `getCookie`, `setCookie`, `openLogin`, `logout` and `openExternal`, wrapped in `src/renderer/src/platform/android.ts`.
- **Sign-in.** Khan's real login page opens inside the app, so the session cookies stay in the app.
- **Google sign-in.** Google may refuse sign-in in embedded webviews. Email and password, Clever and the other providers work.

## Updates

This is a port of Kotassium's updater (`src/main/updater.ts`, with pure helpers in `updater-core.ts`). Every push to `main` publishes a patch release through `.github/workflows/release.yml`. Each release has the macOS zip, the Android APK and `SHA256SUMS` attached.

The installed desktop app checks GitHub 5 s after launch and then every 6 hours. When a newer release exists, the sidebar shows **Update & restart**. Clicking it does the following:

1. Downloads the zip for your Mac and verifies its size and SHA-256.
2. Unpacks it with `ditto`.
3. Quits the app. A detached helper (`~/Library/Caches/CloneAcademy/update/swap.sh`) then:
   - moves the current app aside as `CloneAcademy.app.old`;
   - renames the new app into its place;
   - reopens it.

If any step fails, the helper puts the old app back. It also writes the reason to `install-failed.txt`, and the app shows it on the next launch. Every step is logged in `install.log`.

Updating only works from a packaged app in a writable folder. `bun dev` hides the update UI. `bun run test` runs the updater tests, including a real swap in a temp folder, and the wrapper checks in `scripts/test-wrappers.mjs`.

## Signing in

- **Email/username + password** (including 2FA) uses CloneAcademy's own form. The password goes straight to khanacademy.org and is never stored.
- **Google, Apple, Clever, Microsoft** open Khan's real sign-in page in a window that shares the app's cookie session.
- **Continue as guest** lets you browse and practice without an account.

The session is kept in a persistent Electron partition (`persist:khan`), so you stay signed in between launches.

## How it talks to Khan

Khan has no public API. The app calls the same internal GraphQL endpoint that khanacademy.org uses (`/api/internal/graphql/<operation>`). The request logic lives once, in `src/shared/khan/client.ts`, and both shells use it. On desktop the calls go from the Electron main process through the signed-in session, so cookies and the `x-ka-fkey` CSRF header work the same as in a browser. On Android they go through the native bridge (see [Android](#android)).

That endpoint only accepts operations on a **safelist**, keyed by a hash of the exact query text Khan's frontend sends. `src/shared/khan/operations.json` stores that text and hash for each operation the app uses.

If Khan changes a query, requests fail with `Operation not found in safelist`. Regenerate the file with:

```sh
bun run harvest
```

This loads Khan in headless Chrome, extracts the `gql` templates from its JS bundles, and rebuilds each hash the way Khan's client does: sort fragments, add `__typename`, print, then `string-hash`.

Exercises are graded by Khan's server. The app sends your input in Perseus' format (`attemptProblem`) and shows the result and hints Khan returns.

## Layout

| Path | What |
| --- | --- |
| `src/main/` | Electron main process: windows, sign-in, session, updater |
| `src/main/khan/` | Electron sign-in and session handling for Khan |
| `src/shared/` | IPC contract, shared code for both shells |
| `src/shared/khan/` | Khan client (`client.ts`) and operation safelist (`operations.json`), used by Electron and Android |
| `src/renderer/src/platform/` | Bridge to the native shell: Electron IPC or the Android WebView bridge |
| `src/renderer/src/api/khan.ts` | Typed API used by every page |
| `src/renderer/src/perseus/` | Markdown + KaTeX + widget renderer for Khan content |
| `src/renderer/src/practice/` | Practice-set state machine |
| `src/renderer/src/pages/` | Login, Home, Course, Lesson, Video, Article, Exercise, Profile |
| `android/` | Android shell: `MainActivity`, `NativeBridge`, Gradle build |

## Not supported yet

Quizzes, unit tests and course challenges. Interactive widgets such as graphs, number lines and drag-and-drop show a "Skip / Open on Khan Academy" notice. Programming challenges are also not supported.
