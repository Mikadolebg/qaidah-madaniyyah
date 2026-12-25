# Publishing on Google Play

The app is not on Google Play yet. This page holds everything needed to put it there: the steps, the text of the store page, the answers to Google's forms, and the images (in this folder). It follows Google's rules as they were on 25 December 2026.

## Before you start

- A developer account costs $25, once. With a personal account, Google Play shows your [legal name, your country and your contact email](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en). Use an address made for the app.
- Get written permission for the book and the recordings from their authors. Google may ask for it.
- A recent personal account must first run a [closed test with 12 testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en).
- The first version to send is 1.0.2 or later. Earlier ones don't show the privacy policy inside the app, which Google requires.

## The signing key: do this first

By default, Google creates its own key for a new app. **Don't keep that key.** The app on Google Play would then have a different signature from the one on GitHub, and people could only move from one to the other by uninstalling the app and losing their progress.

Right after creating the app, open the app signing page in Play Console, choose **Change key**, and provide a copy of the project's own key with the tool Google offers there. This has to happen before the first open test or public release, because [the key can't be changed afterwards](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en).

## The file to send

`npm run release -- --publish` also writes `app/play/qaidah-madaniyyah-<version>.aab`. Send that one, never the APK. It comes from the same code and has the same version number as the APK on GitHub, and the script checks that:

- the pages, sounds and texts are the same;
- the updater and its permissions are not in it, since Google Play doesn't let apps update themselves.

To try the build without publishing, run `npm run release -- --play`. That file ends in `-test.aab`: don't send it to Google, because its content may differ from the version on GitHub with the same number.

### Keeping the two in step

- One number for both, in `app/package.json`. Publish on GitHub, then send the file of the same version to Google.
- Google's review takes time, so Google Play may be a version behind for a while. That is fine: each app keeps working and gets its own next update.
- If Google refuses a version, fix it and publish the next number on both sides. Don't reuse a number.
- A user can install one over the other without losing anything, as long as both are signed with the same key and the new one isn't older.

## Store page

**App name** (30 characters at most)

> Qaidah Madaniyyah: Read Arabic

**Short description** (80 at most)

> Tap a letter, a word or a line of the book and hear it read aloud in Arabic.

**Full description** (4,000 at most)

> Learn to read Arabic by tapping a letter and hearing it.
>
> This app holds all 100 pages of Al-Qaidah Al-Madaniyyah, a reading book for beginners by Sheikh Abd al-Muhsin al-Qasim. The pages look the same as in print, except that you can tap a letter, a word or a line and hear it read.
>
> You don't need to know any Arabic. The book starts with the 28 letters, adds the vowels one at a time, then moves on to whole words and the reading signs used in the Quran.
>
> What you can do:
> - Tap a letter, a word, a row or a whole page to hear it.
> - Turn on "Repeat after" to get a pause after each sound and say it yourself.
> - Slow the reading down, or have each box read several times.
> - Take a quiz: you hear a sound and tap the box that matches.
> - See how far you have got in each chapter.
>
> The pages come in 19 languages: Arabic, English, French, Urdu, Indonesian, Malay, Bengali, Hindi, Persian, Russian, Spanish, Italian, Portuguese, Albanian, Hausa, Swahili, Fula, Malayalam and Chinese. The menus come in 32.
>
> Everything works without a connection. There are no ads, no account and nothing to buy, and the app collects no data.
>
> The book, its translations and the recordings belong to their authors and come from a-alqasim.com. The app is a volunteer project, not an official publication.

**Category:** Education. **Price:** free. **Website:** https://github.com/Mikadolebg/qaidah-madaniyyah

**Images**

| Field | File |
|---|---|
| App icon | `icon.png` |
| Feature graphic | `feature-graphic.png` |
| Phone screenshots | `phone-1` to `phone-5` |
| 7-inch and 10-inch tablet screenshots | `tablet-1` to `tablet-5` |

## Answers to the forms

| Form | Answer |
|---|---|
| Privacy policy | https://github.com/Mikadolebg/qaidah-madaniyyah/blob/main/PRIVACY.md |
| Ads | No, the app has no ads. |
| Sign-in details | Everything is available without signing in. |
| Data safety: does the app collect or share user data? | No. Settings and progress stay on the device, and the Google Play version sends nothing. |
| Content rating | Reference or educational app. No to every question: no violence, sex, bad language, drugs, gambling, chat between users, location sharing or purchases. |
| Target audience | Ages 6–8, 9–12, 13–15, 16–17, and 18 and over. The book is for beginners of any age, children included. |
| Permissions | Nothing to declare. The app only asks for internet access. |
| News, government, finance, health | No to each, if asked. |

Choosing children as part of the audience means following Google's [Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en). The app already does: no ads, no account, no data collected, no tracking code. Adding any of these later would mean going through that page again.

If Google doesn't accept the policy on GitHub because it wants a plain web page, turn on GitHub Pages for this repository. The same file is then served at `https://mikadolebg.github.io/qaidah-madaniyyah/PRIVACY`.
