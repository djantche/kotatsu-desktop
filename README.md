<p align="center">
  <img src="docs/icon.svg" alt="" width="112">
</p>

<h1 align="center">Kotatsu Desktop</h1>

<p align="center">
  <strong>Lecteur de mangas gratuit pour PC, sous Windows et Linux.</strong><br>
  Lisez vos mangas, webtoons et BD en ligne ou hors ligne, et vos fichiers CBZ, CBR et ZIP.<br>
  <em>A free manga reader for Windows and Linux — the desktop companion of Kotatsu.</em>
</p>

<p align="center">
  <a href="https://github.com/Kotatsu-Redo/Kotatsu-Redo"><img src="https://img.shields.io/badge/inspir%C3%A9%20de-Kotatsu--Redo-6d5cf0?logo=github" alt="Inspiré de Kotatsu-Redo"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20Linux-lecteur%20de%20mangas-444" alt="Windows et Linux">
  <img src="https://img.shields.io/badge/licence-GPL--3.0-444" alt="Licence GPL-3.0">
</p>

> Version de bureau de **[Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo)** par [@Kotatsu-Redo](https://github.com/Kotatsu-Redo) : un grand merci à toute l'équipe pour l'application Android et pour [kotatsu-parsers-redo](https://github.com/Kotatsu-Redo/kotatsu-parsers-redo), sans qui ce projet n'existerait pas.

![Kotatsu Desktop, lecteur de mangas pour PC](docs/screenshots/accueil.png)

Kotatsu Desktop est un **lecteur de mangas pour ordinateur**. Il reprend les fonctions de l'application Android [Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo), avec une interface pensée pour un grand écran, le clavier et la souris.

Vous lisez déjà sur votre téléphone avec Kotatsu, Mihon ou Tachiyomi ? Kotatsu Desktop est fait pour retrouver la même chose sur votre PC : votre bibliothèque, vos sources et votre progression.

## Ce qu'il sait faire

- **Lire des mangas en ligne** depuis plus de 900 sites, en français comme dans d'autres langues, avec recherche, genres et filtres.
- **Lire vos fichiers** : CBZ, ZIP, CBR et dossiers d'images. Choisissez votre dossier de mangas, les séries sont repérées toutes seules.
- **Lire hors ligne** : choisissez les chapitres à télécharger, un par un ou par intervalle, puis lisez sans connexion.
- **Afficher sa bibliothèque à sa façon** : grille, mur de couvertures, cartes détaillées (état, note, genres, résumé, avancement) ou liste ; les tomes d'une série peuvent aussi s'afficher avec leur couverture.
- **Suivre ses lectures sur AniList et MyAnimeList** : reliez un manga à votre compte, les chapitres terminés y sont reportés.
- **Renommer un manga** dans l'application, sans toucher à vos fichiers.
- **Un vrai lecteur de bureau** : page simple ou double page, sens manga (de droite à gauche), défilement vertical ou webtoon, zoom, loupe, rotation, vignettes des pages, rognage des marges, réglage des couleurs, défilement automatique, plein écran.
- **Des raccourcis clavier pour tout** : tourner les pages, changer de chapitre, de mode ou d'ajustement, aller à une page… La touche `?` les affiche.
- **Retrouver vos lectures du téléphone** : la sauvegarde de Kotatsu sur Android s'importe telle quelle (historique, favoris, signets, sources, réglages, statistiques), et vos téléchargements Android se lisent directement.
- **Rester à jour** : les nouveaux chapitres de vos séries sont repérés, notifiés, et peuvent se télécharger seuls.
- **Garder la main sur ses données** : favoris rangés par catégories, statistiques de lecture, sauvegardes automatiques, verrouillage par mot de passe, thème clair, sombre ou noir pur.

## Captures d'écran

| | |
| --- | --- |
| ![Favoris rangés par catégories](docs/screenshots/favoris.png) | ![Fiche d'un manga en thème sombre](docs/screenshots/fiche.png) |
| *Les favoris, rangés par catégories* | *La fiche d'un manga, en thème sombre* |
| ![Lecteur de mangas en double page avec ses réglages](docs/screenshots/lecteur.png) | ![Import de fichiers CBZ et CBR](docs/screenshots/import.png) |
| *Le lecteur en double page et ses réglages* | *L'import des mangas déjà sur l'ordinateur* |
| ![Bibliothèque en cartes détaillées](docs/screenshots/cartes.png) | |
| *La vue en cartes détaillées* | |

Les œuvres visibles sur ces captures ont été créées pour l'occasion.

## Ajouter les mangas de son ordinateur

Dans **Sur ce PC → Importer un dossier**, choisissez le dossier où vous rangez vos mangas. Les séries sont repérées toutes seules : vous pouvez corriger leur titre, en laisser de côté, ou les ranger directement dans une catégorie de favoris.

Au lancement, l'application vérifie en quelques instants ce qui a changé dans vos dossiers : seuls les mangas ajoutés ou modifiés sont relus.

Pour retirer un manga, faites un clic droit sur sa couverture. Vous choisissez alors de garder ses fichiers ou de les envoyer à la corbeille.

## Relier AniList ou MyAnimeList

Dans **Réglages → Suivi**, chaque service vous demande de créer une seule fois un identifiant gratuit :

1. Ouvrez la page de création depuis le bouton proposé, et collez-y l'adresse de retour affichée par l'application (sur MyAnimeList, choisissez le type « other »).
2. Copiez l'identifiant client (« Client ID ») dans Kotatsu Desktop, puis connectez-vous.
3. Sur la fiche d'un manga, ouvrez **Suivi** et choisissez l'œuvre correspondante.

## Reprendre ses données du téléphone

1. Dans Kotatsu sur Android : **Réglages → Sauvegarde et restauration → Créer une sauvegarde**.
2. Copiez le fichier `.bk.zip` sur l'ordinateur.
3. Dans Kotatsu Desktop : **Réglages → Sauvegardes → Importer**.

Pour les mangas téléchargés sur le téléphone, copiez le dossier `Android/data/io.github.kotatsuredo.kotatsu/files/manga` (et `Download/Manga` si vous l'utilisez), puis choisissez-le dans **Sur ce PC → Importer un dossier**.

## Où sont rangées vos données

| | Windows | Linux |
| --- | --- | --- |
| Bibliothèque et réglages | `%APPDATA%\Kotatsu Desktop` | `~/.config/Kotatsu Desktop` |
| Sauvegardes automatiques | `Documents\Kotatsu\Sauvegardes` | `~/Documents/Kotatsu/Sauvegardes` |
| Téléchargements | `Documents\Kotatsu` | `~/Documents/Kotatsu` |
| Cache des images | `%LOCALAPPDATA%\Kotatsu Desktop\Cache` | `~/.cache/Kotatsu Desktop` |

Les dossiers de sauvegarde et de téléchargement se changent dans les réglages. **Réglages → À propos** ouvre chacun d'eux.

## In English

**Kotatsu Desktop** is a free and open-source **manga reader for Windows and Linux**. It brings the features of the Android app [Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo) to the desktop: read manga, manhwa, webtoons and comics online from 900+ sources or offline, open your own **CBZ, CBR and ZIP** files, import your Kotatsu backup from your phone, and enjoy a reader built for keyboard and mouse (double-page spreads, right-to-left manga mode, webtoon scrolling, zoom, magnifier, rotation, page thumbnails, keyboard shortcuts), plus AniList and MyAnimeList tracking. The interface is currently in French.

## Avertissements

- Kotatsu Desktop **n'héberge ni ne distribue aucun contenu**. Il affiche ce que publient des sites tiers, qui en sont seuls responsables.
- Respectez les droits d'auteur et les lois de votre pays. Quand c'est possible, soutenez les auteurs et éditeurs en achetant leurs œuvres.
- Les sites changent souvent : une source peut cesser de fonctionner du jour au lendemain.
- Ce projet est **indépendant** : il n'est ni affilié à l'équipe de Kotatsu-Redo, ni soutenu par elle, ni par aucun des sites accessibles depuis l'application.
- L'application est fournie **sans aucune garantie**, comme le précise sa licence.

## Licence

Kotatsu Desktop est un logiciel libre, distribué sous licence **GNU GPL v3** : voir [LICENSE](LICENSE).

## Remerciements

- [Kotatsu-Redo](https://github.com/Kotatsu-Redo/Kotatsu-Redo), l'application dont celle-ci s'inspire, et dont l'icône a été reprise et recolorée
- [kotatsu-parsers-redo](https://github.com/Kotatsu-Redo/kotatsu-parsers-redo), qui donne accès aux sites de lecture
- [YACReader](https://github.com/YACReader/yacreader) et [Houdoku](https://github.com/xgi/houdoku), dont le lecteur s'est inspiré
- La police [Manrope](https://github.com/sharanda/manrope), sous licence SIL Open Font

---

Pour compiler l'application ou y contribuer : [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md). Ce qui est repris de l'application Android, et ce qui manque encore : [docs/PARITE.md](docs/PARITE.md).
