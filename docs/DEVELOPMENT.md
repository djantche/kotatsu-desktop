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

## Layout

| Folder | Content |
| --- | --- |
| `engine/` | Source engine: the `kotatsu-parsers-redo` Kotlin library in a Java process |
| `electron/` | Main process: SQLite database, downloads, backups, local library, tracking, built-in browser |
| `src/` | Next.js interface (static export) and Tailwind CSS |
| `shared/` | Shared types |
| `tests/` | Unit tests |

## Updating the sources

Sources do not update by themselves as they do on Android: change `parsersVersion` in `engine/gradle.properties`, then run `npm run engine`.
