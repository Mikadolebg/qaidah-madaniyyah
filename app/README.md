# القاعدة المدنية — livre interactif

Les pages du livre de Cheikh Dr ‘Abd Al-Mouhsin Al-Qâsim, à l'identique, avec chaque case et chaque mot à écouter.
19 éditions du livre (arabe, anglais, français, ourdou, indonésien, malais, bengali, hindi, persan, russe, espagnol, italien,
portugais, albanais, haoussa, swahili, peul, malayalam, chinois) ; voix d'Abdullah Al-Waayely ; répétition ; quiz ; fonctionne hors connexion.

Réglages : langue de l'application (32 langues), langue des pages et sens des pages d'un côté ;
vitesse (×0,5 à ×3 par quart) et nombre de lectures de l'autre.
Au premier lancement : application en anglais, pages arabes de droite à gauche.

    npm install
    npm run dev       # site en local
    npm test          # tests
    npm run build     # site à publier : dossier dist/
    npm run android   # met à jour le projet android/
    npm run apk       # APK de test, toujours en compilation propre (sinon il garde des trous)
    npm run release   # APK signé dans release/ ; avec « -- --publish », le publie sur GitHub

## Publier une nouvelle version

1. Changer `version` dans `package.json` (`npm version 1.0.1 --no-git-tag-version`).
2. Ajouter un paragraphe `## 1.0.1` en haut de `../CHANGELOG.md`.
3. Enregistrer dans git et envoyer : `git commit`, `git push`.
4. `npm run release -- --publish`.

Les applications déjà installées lisent `latest.json` dans la dernière version publiée, téléchargent l'APK,
vérifient sa taille et son empreinte, puis Android vérifie sa signature.
La clé de signature est hors du dépôt, dans `../../qaidah-signature/` (ou `-PqaidahSigning=chemin`). La perdre empêche toute mise à jour.

Deux variantes Android : `github` contient ce mécanisme ; `play` ne l'a pas, car Google Play interdit aux applications
de se mettre à jour autrement que par lui. Pour Google Play : `gradlew bundlePlayRelease`.

## Ajouter une langue à l'application

1. Copier `src/locales/en.json` sous le code de la langue (par exemple `th.json`) et traduire.
2. Ajouter sa ligne dans `APP_LANGS` (`src/i18n.ts`), et son code dans `RTL` si elle s'écrit de droite à gauche.
3. `npm test` vérifie que rien ne manque.

Les traductions ont été écrites puis relues par une IA : une relecture par un locuteur natif reste utile,
surtout pour le somali, l'amharique, le pachto, le kirghize et le kurde.

## Comment les pages sont rangées

Les 16 dernières éditions ont la mise en page française et presque les mêmes images. Pour ne rien stocker deux fois :

- `public/pages/<langue>/NNN.svg` : la page, avec des renvois ;
- `public/pages/<langue>/paths.<empreinte>.json` : les tracés longs de l'édition (lettres, ornements) ;
- `public/pages/shared/<empreinte>.webp` : les images communes à toutes les éditions.

`src/pageimage.ts` reconstitue la page à l'affichage. Les zones tactiles d'une traduction sont celles du français,
sauf les cadres qui lui sont propres dans `book.json`.

Quatre mots des traductions diffèrent de l'enregistrement arabe (trois page 91, un page 92) : ils restent muets.
Une image n'est partagée entre deux éditions que si aucun trait d'encre ne manque de l'une à l'autre (`tools/inkcheck.py`).

## Droits

Le livre, ses traductions et les enregistrements appartiennent à leurs auteurs (« حقوق الطبع محفوظة », page 2).
Ce projet est gratuit et destiné à l'enseignement : pas de vente, pas de publicité.

La fabrication des données est décrite dans `tools/README.md`.
