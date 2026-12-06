# Development

## Requirements

- Node.js 24 or later
- JDK 17 to build the source engine (`/usr/lib/jvm/java-17-openjdk` is detected, otherwise set `JDK17_HOME`)

## Commands

| Command | Effect |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run build` | Build the engine, the interface and Electron |
| `npm start` | Run the built application |
| `npm run dev` | Development with hot reload (after one `npm run engine`) |
| `npm test` | Unit tests |
| `npm run typecheck` | Type checking |
| `npm run dist` | Installable package with a trimmed Java runtime: `.exe` on Windows, AppImage on Linux |

Each package is built on the system it targets. `KOTATSU_DATA_DIR=<folder>` runs the app on a test profile.

## Releases

Set `version` in `package.json`, then push the matching `v*` tag. GitHub Actions builds the AppImage and the Windows installer and creates a draft release with both files, to publish from the Releases page. Running the “Release” workflow by hand from the Actions tab only keeps the files as artifacts. The AniList client ID comes from the `ANILIST_CLIENT_ID` repository variable.

## Layout

| Folder | Content |
| --- | --- |
| `engine/` | Source engine: the `kotatsu-parsers-redo` Kotlin library in a Java process |
| `electron/` | Main process: SQLite database, downloads, backups, local library, tracking, built-in browser |
| `src/` | Next.js interface (static export) and Tailwind CSS |
| `shared/` | Shared types and translations |
| `tests/` | Unit tests |

## AniList client ID

Put `ANILIST_CLIENT_ID=…` in a `.env` file at the root before building: it is embedded in the app, so users only have to sign in. The redirect URL of that AniList client must be `http://localhost/kotatsu-desktop`. Without it, the app asks each user for their own client ID. The client secret is never needed.

## Translations

The English sentence is the key: write `t('Delete')` in the code and add `'Delete': 'Supprimer'` to `shared/fr.ts`. The type check refuses a key that is missing from that file. Use `tn()` for plurals, `{name}` for parameters, and a `|context` suffix when one English word needs two translations.

## Updating the sources

Sources do not update by themselves as they do on Android: change `parsersVersion` in `engine/gradle.properties`, then run `npm run engine`.
