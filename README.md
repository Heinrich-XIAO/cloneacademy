<img src="assets/icon.svg" width="64" height="64" alt="">

# CloneAcademy

A desktop Khan Academy client with its own UI. Sign in to your real Khan Academy account, then browse courses, watch videos, read articles and practice exercises. Progress, points and answers count on your Khan account.

## Run it

From source:

```sh
bun install
bun dev        # opens the app with hot reload
```

As a real app: download `CloneAcademy-<version>-arm64.zip` from [Releases](https://github.com/Heinrich-XIAO/cloneacademy/releases), unzip it and move `CloneAcademy.app` to `/Applications`. The app is unsigned, so open it the first time with right-click → **Open**. To build the zip yourself, run `bun run dist` (output goes to `release/`).

## Updates

This is a port of Kotassium's updater (`src/main/updater.ts`, with pure helpers in `updater-core.ts`). Every push to `main` publishes a patch release through `.github/workflows/release.yml`, with the zip and `SHA256SUMS` attached.

The installed app checks GitHub 5 s after launch and then every 6 hours. When a newer release exists, the sidebar shows **Update & restart**. Clicking it does the following:

1. Downloads the zip for your Mac and verifies its size and SHA-256.
2. Unpacks it with `ditto`.
3. Quits the app. A detached helper (`~/Library/Caches/CloneAcademy/update/swap.sh`) then:
   - moves the current app aside as `CloneAcademy.app.old`;
   - renames the new app into its place;
   - reopens it.

If any step fails, the helper puts the old app back. It also writes the reason to `install-failed.txt`, and the app shows it on the next launch. Every step is logged in `install.log`.

Updating only works from a packaged app in a writable folder. `bun dev` hides the update UI. `bun run test` runs the updater tests, including a real swap in a temp folder.

## Signing in

- **Email/username + password** (including 2FA) uses CloneAcademy's own form. The password goes straight to khanacademy.org and is never stored.
- **Google, Apple, Clever, Microsoft** open Khan's real sign-in page in a window that shares the app's cookie session.
- **Continue as guest** lets you browse and practice without an account.

The session is kept in a persistent Electron partition (`persist:khan`), so you stay signed in between launches.

## How it talks to Khan

Khan has no public API. The app calls the same internal GraphQL endpoint that khanacademy.org uses (`/api/internal/graphql/<operation>`). Calls go from the Electron main process through the signed-in session, so cookies and the `x-ka-fkey` CSRF header work the same as in a browser.

That endpoint only accepts operations on a **safelist**, keyed by a hash of the exact query text Khan's frontend sends. `src/main/khan/operations.json` stores that text and hash for each operation the app uses (listed in `src/shared/operations.ts`).

If Khan changes a query, requests fail with `Operation not found in safelist`. Regenerate the file with:

```sh
bun run harvest
```

This loads Khan in headless Chrome, extracts the `gql` templates from its JS bundles, and rebuilds each hash the way Khan's client does: sort fragments, add `__typename`, print, then `string-hash`.

Exercises are graded by Khan's server. The app sends your input in Perseus' format (`attemptProblem`) and shows the result and hints Khan returns.

## Layout

| Path | What |
| --- | --- |
| `src/main/khan/` | GraphQL client, sign-in, operation safelist |
| `src/shared/` | IPC contract, allowed operations |
| `src/renderer/src/api/khan.ts` | Typed API used by every page |
| `src/renderer/src/perseus/` | Markdown + KaTeX + widget renderer for Khan content |
| `src/renderer/src/practice/` | Practice-set state machine |
| `src/renderer/src/pages/` | Login, Home, Course, Lesson, Video, Article, Exercise, Profile |

## Not supported yet

Quizzes, unit tests and course challenges. Interactive widgets such as graphs, number lines and drag-and-drop show a "Skip / Open on Khan Academy" notice. Programming challenges are also not supported.
