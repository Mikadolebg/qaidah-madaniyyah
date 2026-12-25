# App

A website built with TypeScript and Vite, with no framework, packaged for Android with Capacitor.

    npm install
    npm run dev       # local site
    npm test          # tests
    npm run build     # site to publish, in dist/
    npm run android   # updates the android/ project
    npm run apk       # debug APK, always a clean build (otherwise the file keeps gaps and grows)
    npm run release   # signed APK in release/, in about 2 minutes; add "-- --publish" to publish it on GitHub
    npm run site      # publishes the website

The scripts that made the pages and the sound timings are described in [tools/README.md](tools/README.md).

## Publishing a version

1. Change the version: `npm version 1.0.1 --no-git-tag-version`.
2. In `../CHANGELOG.md`, rename the `## Next version` section to `## 1.0.1`. It becomes the release notes.
3. Commit and push.
4. Run `npm run release -- --publish`.

Before anything is published, the script takes the APK that is on GitHub and updates it to the new one with the Java code of the updater. If the result is not identical, if it has to download more than what changed, or if the signing key is not the same, it stops there. It also prints the size of the update.

A few days later, run `npm run problems`. When a phone can't rebuild a version, or when Android refuses to install it, the app downloads `problem-rebuild.txt` or `problem-install.txt` from that release, and GitHub counts the downloads. A full phone, a lost connection or a user who says no is not counted.

Installed apps read `latest.json` from the latest release, then rebuild the new APK on the phone. The release also contains `qaidah-madaniyyah.apk.pieces`, the list of every file in the APK with its hash. The app copies the files it already has, even if they were renamed or moved, and downloads only the others. A version that changes only the code is a download of about 3 MB instead of 137.

The rebuilt APK is the published one, byte for byte. The app checks its size and hash, and Android checks the signature. If the list is missing or the result is different, the app downloads the whole APK. Version 1.0.0 always does, because it came out before this.

After a change to `scripts/pieces.mjs`, run `UPDATE_PIECES=1 npx vitest run tests/pieces.test.mjs` to refresh the list used by the Android tests.

The signing key is not in the repository. The build looks for it in `../../qaidah-signature/`, or wherever `-PqaidahSigning=path` points. If the key is lost, installed apps can no longer be updated.

There are two Android builds. `github` contains the updater. `play` doesn't, because Google Play forbids apps from updating themselves any other way. Each published version also gives a file for Google Play, in `play/`. [docs/google-play](../docs/google-play/README.md) explains what to do with it.

## Publishing the website

The website is at <https://mikadolebg.github.io/rules-of-medina/>. Commit and push, then run `npm run site`. It runs the tests, builds the site, sends the files that changed to the [rules-of-medina](https://github.com/Mikadolebg/rules-of-medina) repository and waits until they are online. That repository only holds the built files. It is separate because GitHub Pages uses the name of the repository as the address, and installed apps look for their updates under the name of this one. GitHub Pages is set to serve its `main` branch.

Publishing a version of the app does not update the website, and the other way round.

## Adding a menu language

1. Copy `src/locales/en.json` to the code of the language (`th.json` for example) and translate it.
2. Add a line to `APP_LANGS` in `src/i18n.ts`, and add the code to `RTL` if the language is written right to left.
3. Run `npm test`, which reports anything missing.

Somali, Amharic, Pashto, Kyrgyz and Kurdish are the translations that most need a native reader.

## How pages are stored

Sixteen of the editions share the layout of the French one and nearly all its images. To avoid storing anything twice:

- `public/pages/<lang>/NNN.svg` is the page, with references;
- `public/pages/<lang>/paths.<hash>.json` holds the long outlines that several pages of that edition share (letters, ornaments);
- `public/pages/shared/<hash>.webp` holds the images shared by all editions.

`src/pageimage.ts` puts the page back together when it is shown. The touch areas of a translation are those of the French edition, except for the boxes listed for that edition in `book.json`. Two editions share an image only if no ink stroke is missing from either (`tools/inkcheck.py`).

## Known gaps

- Four words in the translated editions differ from the Arabic recording (three on page 91, one on page 92). They stay silent, so nobody hears something other than what is printed.
- The recording of page 6 also reads point 11, which is printed on page 7. Nothing is highlighted at that moment.
- On page 82, the end of point 6 is printed but doesn't seem to be in the recording.
