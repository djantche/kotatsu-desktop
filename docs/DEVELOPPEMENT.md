# Développement

## Prérequis

- Node.js 24 ou plus récent
- JDK 17 pour compiler le moteur de sources (`/usr/lib/jvm/java-17-openjdk` est détecté, sinon définir `JDK17_HOME`)

## Commandes

| Commande | Effet |
| --- | --- |
| `npm install` | Installe les dépendances |
| `npm run build` | Compile le moteur, l'interface et Electron |
| `npm start` | Lance l'application compilée |
| `npm run dev` | Développement avec rechargement à chaud (après un `npm run engine`) |
| `npm test` | Tests unitaires |
| `npm run typecheck` | Vérification des types |
| `npm run dist` | Paquet installable avec un Java réduit embarqué : `.exe` sous Windows, AppImage sous Linux |

Chaque paquet se construit sur le système qu'il vise. `KOTATSU_DATA_DIR=<dossier>` lance l'application sur un profil d'essai.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `engine/` | Moteur de sources : la bibliothèque Kotlin `kotatsu-parsers-redo` dans un processus Java |
| `electron/` | Processus principal : base SQLite, téléchargements, sauvegardes, bibliothèque locale, navigateur intégré |
| `src/` | Interface Next.js (export statique) et Tailwind CSS |
| `shared/` | Types communs |
| `tests/` | Tests unitaires |

## Mettre à jour les sources

Les sources ne se mettent pas à jour toutes seules comme sur Android : changer `parsersVersion` dans `engine/gradle.properties`, puis `npm run engine`.
