# How the data was made

These scripts turn the official PDFs and MP3s into `public/data/book.json` and `public/pages/`. They expect a working folder `S` containing `dl/{ar1,en,fr}/book.pdf`, and run in this order:

| Script | What it does |
|---|---|
| `list_audio.py` | lists the official MP3s from the pages the QR codes point to |
| `strip_images.py` | removes the 467 KB image hidden in each MP3, without touching the sound |
| `assets.py`, `icon.py`, `droid.py` | SVG pages, covers, web and Android icons |
| `cells.py`, `frgrid.py` | position of the boxes (Arabic and English, then French) |
| `seg.py` | splits each MP3 into segments separated by silence |
| `refine.py` | restores starts and ends of sounds too short for `seg.py` to see |
| `asr.py` | transcribes the segments locally (Whisper, on a graphics card) |
| `fix_segments.py` | separates two sentences that run together in the recording of page 20 |
| `lex.py` | words of the book, and the spelling-out rule explained on pages 22 and 44 |
| `titles.py` | exact sentences of the headers and titles, as they are read |
| `align.py`, `boxes.py`, `textpages.py` | link segments, words and boxes; a title is only placed if it is heard |
| `build.py` | writes `book.json` |
| `verify.py` | check: word heard in the last segment against the written word |
| `review.py` | check: each sound against the text under its box, and a search for shifts |
| `reviewtext.py` | same check for the text pages |
| `compare.py` | finds the words that differ between editions |

For the 16 editions added later (PDFs in `books/`):

| Script | What it does |
|---|---|
| `ed.py` | list of editions and their quirks |
| `svg17.py` | converts the pages and extracts their images |
| `cluster.py`, `inkcheck.py` | group identical images, stroke by stroke |
| `cells17.py`, `shift.py` | compare each box with the French one, already checked, and measure shifts |
| `boxes17.py`, `merge17.py` | boxes specific to each edition, added to `book.json` |
| `checktitles.py` | check: titles and labels at the right height in every edition |
| `assets17.py` | writes `public/pages/` for the 19 editions |
| `ownpaths.py` | puts the outlines that only one page uses into that page, so that the first page loads faster |

The last review compared 4,117 sounds with their transcripts, and 94.2% matched. Most of the others are single letters that Whisper hears badly.

Needs `pymupdf numpy pillow opencv-python-headless faster-whisper`, plus `ffmpeg`.
