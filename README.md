# Qaidah Madaniyyah

Learn to read Arabic by tapping a letter and hearing it.

![Three screens of the app: a page with one letter highlighted, the quiz, and the table of contents](docs/screenshots.png)

This website and Android app hold all 100 pages of *Al-Qaidah Al-Madaniyyah*, a reading book for beginners by Sheikh Abd al-Muhsin al-Qasim, imam at the Prophet's Mosque in Madinah. It is the textbook used in the study circles of the two holy mosques, in Makkah and Madinah. The pages look the same as in print, except that you can tap a letter, a word or a line and hear it read.

You don't need to know any Arabic. The book starts with the 28 letters, adds the vowels one at a time, then moves on to whole words and the reading signs used in the Quran.

**[Open the website](https://mikadolebg.github.io/rules-of-medina/)** (nothing to install, on a phone, a tablet or a computer)

**[Download for Android](https://github.com/Mikadolebg/qaidah-madaniyyah/releases/latest/download/qaidah-madaniyyah.apk)** (free, 137 MB, Android 7 or later)

## Your first lesson

1. Tap the menu at the top left, choose chapter 1, *The Alphabet*, then turn to page 15 with the arrows at the bottom.
2. Tap a letter to hear it. The green arrow beside a row plays the row, and the big button plays the whole page. Hold a letter to listen from there to the end of the page.
3. Turn on **Repeat after**. The app then pauses after each sound so you can say it yourself.
4. When the page feels easy, tap **Quiz**. You hear a sound and tap the box that matches.

If the reading goes too fast, slow it down in the settings, or have each box read several times. You can also shorten the pauses between sounds, or make them longer, without changing the voice.

## Languages

The pages open in Arabic. In the settings you can switch to an edition with titles and explanations in English, French, Urdu, Indonesian, Malay, Bengali, Hindi, Persian, Russian, Spanish, Italian, Portuguese, Albanian, Hausa, Swahili, Fula, Malayalam or Chinese. The menus come in 32 languages.

The translations of the book are the official ones. The menus were translated by AI, and most of them haven't been checked by a native speaker. If something reads badly in your language, please [open an issue](https://github.com/Mikadolebg/qaidah-madaniyyah/issues).

## Installing

Open the downloaded file on your phone. Android asks for permission the first time you install an app from outside Google Play. The app then appears under the book's Arabic name, القاعدة المدنية, and works without a connection.

When it starts, it asks GitHub whether there is a newer version and downloads it over Wi-Fi. It never installs one until you say so, and you can turn the check off in the settings.

The app has no account, no ads and no tracking. If an update goes wrong, it downloads a tiny file from GitHub so that the download counter there goes up by one. That tells us there is a problem to fix, but not whose phone it was. The [privacy policy](PRIVACY.md) has the details.

## Found a mistake?

The recordings were matched to the boxes by software, then checked. If a box plays the wrong sound, [open an issue](https://github.com/Mikadolebg/qaidah-madaniyyah/issues) with the page number and the word. That is the most useful thing you can report.

## Rights

The book, its translations and the recordings belong to their authors and come from [a-alqasim.com](https://a-alqasim.com). The app is a volunteer project, not an official publication. It is free. Please don't sell it or put ads in it.

## Code

The app is written in TypeScript and packaged for Android with Capacitor. [app/README.md](app/README.md) explains how to run it and publish a version. The PDFs used to build the pages are in [books](books).
