# App

A website built with TypeScript and Vite, with no framework, packaged for Android with Capacitor.

    npm install
    npm run dev       # local site
    npm test          # tests
    npm run build     # site to publish, in dist/
    npm run android   # updates the android/ project
    npm run apk       # debug APK, always a clean build (otherwise the file keeps gaps and grows)
    npm run release   # signed APK in release/; add "-- --publish" to publish it on GitHub

The scripts that made the pages and the sound timings are described in [tools/README.md](tools/README.md).

## Publishing a version

1. Change the version: `npm version 1.0.1 --no-git-tag-version`.
2. Add a `## 1.0.1` section at the top of `../CHANGELOG.md`. It becomes the release notes.
3. Commit and push.
4. Run `npm run release -- --publish`.

Installed apps read `latest.json` from the latest release, download the APK, and check its size and hash. Android then checks the signature.

The signing key is not in the repository. The build looks for it in `../../qaidah-signature/`, or wherever `-PqaidahSigning=path` points. If the key is lost, installed apps can no longer be updated.

There are two Android builds. `github` contains the updater. `play` doesn't, because Google Play forbids apps from updating themselves any other way. For Google Play, run `gradlew bundlePlayRelease`.

## Adding a menu language

1. Copy `src/locales/en.json` to the code of the language (`th.json` for example) and translate it.
2. Add a line to `APP_LANGS` in `src/i18n.ts`, and add the code to `RTL` if the language is written right to left.
3. Run `npm test`, which reports anything missing.

Somali, Amharic, Pashto, Kyrgyz and Kurdish are the translations that most need a native reader.

## How pages are stored

Sixteen of the editions share the layout of the French one and nearly all its images. To avoid storing anything twice:

- `public/pages/<lang>/NNN.svg` is the page, with references;
- `public/pages/<lang>/paths.<hash>.json` holds the long outlines of that edition (letters, ornaments);
- `public/pages/shared/<hash>.webp` holds the images shared by all editions.

`src/pageimage.ts` puts the page back together when it is shown. The touch areas of a translation are those of the French edition, except for the boxes listed for that edition in `book.json`. Two editions share an image only if no ink stroke is missing from either (`tools/inkcheck.py`).

## Known gaps

- Four words in the translated editions differ from the Arabic recording (three on page 91, one on page 92). They stay silent, so nobody hears something other than what is printed.
- The recording of page 6 also reads point 11, which is printed on page 7. Nothing is highlighted at that moment.
- On page 82, the end of point 6 is printed but doesn't seem to be in the recording.
