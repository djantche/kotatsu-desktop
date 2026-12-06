<p align="center">
  <img src="docs/icon.svg" alt="" width="112">
</p>

<h1 align="center">Kotatsu Desktop</h1>

<p align="center">
  <strong>A free manga reader for Windows and Linux.</strong><br>
  Read manga, manhwa, webtoons and comics online or offline, and open your own CBZ, CBR and ZIP files.
</p>

<p align="center">
  <a href="https://github.com/Kotatsu-Redo/Kotatsu-Redo"><img src="https://img.shields.io/badge/inspired%20by-Kotatsu--Redo-6d5cf0?logo=github" alt="Inspired by Kotatsu-Redo"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20Linux-manga%20reader-444" alt="Windows and Linux">
  <img src="https://img.shields.io/badge/license-GPL--3.0-444" alt="GPL-3.0 license">
</p>

> Desktop version of **[Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo)** by [@Kotatsu-Redo](https://github.com/Kotatsu-Redo): many thanks to the whole team for the Android app and for [kotatsu-parsers-redo](https://github.com/Kotatsu-Redo/kotatsu-parsers-redo), without which this project would not exist.

![Kotatsu Desktop, a manga reader for PC](docs/screenshots/accueil.png)

Kotatsu Desktop is a **manga reader for your computer**. It brings the features of the Android app [Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo) to the desktop, with an interface designed for a large screen, a keyboard and a mouse.

Already reading on your phone with Kotatsu, Mihon or Tachiyomi? Kotatsu Desktop gives you the same on your PC: your library, your sources and your progress.

> The interface is currently available in **French** only.

## Features

- **Read manga online** from more than 900 sites in many languages, with search, genres and filters.
- **Read your own files**: CBZ, ZIP, CBR and image folders. Pick your manga folder and the series are detected automatically.
- **Read offline**: choose the chapters to download, one by one or by range, then read without a connection.
- **Show your library your way**: grid, cover wall, detailed cards (status, rating, genres, summary, progress) or list. The volumes of a series can be shown with their covers too.
- **Track your reading on AniList and MyAnimeList**: link a manga to your account and finished chapters are reported to it.
- **Rename a manga** inside the app, without touching your files.
- **A real desktop reader**: single or double page, right-to-left manga mode, vertical or webtoon scrolling, zoom, magnifier, rotation, page thumbnails, margin cropping, colour adjustments, auto-scroll, full screen.
- **Keyboard shortcuts for everything**: turn pages, change chapter, mode or fit, jump to a page… Press `?` to see them all.
- **Bring your reading over from your phone**: a Kotatsu backup from Android imports as it is (history, favourites, bookmarks, sources, settings, statistics), and your Android downloads can be read directly.
- **Stay up to date**: new chapters of your series are detected, notified and can be downloaded automatically.
- **Keep control of your data**: favourites sorted into categories, reading statistics, automatic backups, password lock, light, dark or pure black theme.

## Screenshots

| | |
| --- | --- |
| ![Favourites sorted into categories](docs/screenshots/favoris.png) | ![A manga page in the dark theme](docs/screenshots/fiche.png) |
| *Favourites, sorted into categories* | *A manga page, in the dark theme* |
| ![Manga reader in double page with its settings](docs/screenshots/lecteur.png) | ![Importing CBZ and CBR files](docs/screenshots/import.png) |
| *The reader in double page, with its settings* | *Importing the manga already on your computer* |
| ![Library as detailed cards](docs/screenshots/cartes.png) | |
| *The detailed card view* | |

The works shown in these screenshots were created for the occasion.

## Adding the manga on your computer

In **Sur ce PC → Importer un dossier** (*On this PC → Import a folder*), choose the folder where you keep your manga. Series are detected automatically: you can fix their titles, leave some out, or put them straight into a favourites category.

At start-up, the app quickly checks what changed in your folders: only added or modified manga are read again.

To remove a manga, right-click its cover. You then choose whether to keep its files or send them to the trash.

## Connecting AniList or MyAnimeList

In **Réglages → Suivi** (*Settings → Tracking*), each service asks you to create a free client identifier, once:

1. Open the creation page with the button provided, and paste the redirect address shown by the app (on MyAnimeList, choose the type “other”).
2. Copy the “Client ID” into Kotatsu Desktop, then sign in.
3. On a manga page, open **Suivi** (*Tracking*) and pick the matching work.

## Bringing your data over from your phone

1. In Kotatsu on Android: **Settings → Backup and restore → Create backup**.
2. Copy the `.bk.zip` file to your computer.
3. In Kotatsu Desktop: **Réglages → Sauvegardes → Importer** (*Settings → Backups → Import*).

For the manga downloaded on your phone, copy the folder `Android/data/io.github.kotatsuredo.kotatsu/files/manga` (and `Download/Manga` if you use it), then pick it in **Sur ce PC → Importer un dossier**.

## Where your data is stored

| | Windows | Linux |
| --- | --- | --- |
| Library and settings | `%APPDATA%\Kotatsu Desktop` | `~/.config/Kotatsu Desktop` |
| Automatic backups | `Documents\Kotatsu\Sauvegardes` | `~/Documents/Kotatsu/Sauvegardes` |
| Downloads | `Documents\Kotatsu` | `~/Documents/Kotatsu` |
| Image cache | `%LOCALAPPDATA%\Kotatsu Desktop\Cache` | `~/.cache/Kotatsu Desktop` |

The backup and download folders can be changed in the settings. **Réglages → À propos** (*Settings → About*) opens each of them.

## Disclaimer

- Kotatsu Desktop **does not host or distribute any content**. It displays what third-party sites publish, and they alone are responsible for it.
- Respect copyright and the laws of your country. Whenever you can, support authors and publishers by buying their work.
- Sites change often: a source may stop working overnight.
- This project is **independent**: it is not affiliated with or endorsed by the Kotatsu-Redo team, nor by any of the sites reachable from the app.
- The app is provided **without any warranty**, as stated in its license.

## License

Kotatsu Desktop is free software, distributed under the **GNU GPL v3**: see [LICENSE](LICENSE).

## Acknowledgements

- [Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo), the app this one is inspired by, whose icon was reused and recoloured
- [kotatsu-parsers-redo](https://github.com/Kotatsu-Redo/kotatsu-parsers-redo), which gives access to the reading sites
- [YACReader](https://github.com/YACReader/yacreader) and [Houdoku](https://github.com/xgi/houdoku), which inspired the reader
- The [Manrope](https://github.com/sharanda/manrope) font, under the SIL Open Font License

---

To build the app or contribute: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). What is carried over from the Android app, and what is still missing: [docs/PARITY.md](docs/PARITY.md).
