# Fabrication des données

Ces scripts transforment les PDF et les MP3 officiels en `public/data/book.json` et `public/pages/`.
Ils attendent un dossier de travail `S` contenant `dl/{ar1,en,fr}/book.pdf`, puis s'exécutent dans cet ordre :

| Script | Rôle |
|---|---|
| `list_audio.py` | liste les MP3 officiels depuis les pages visées par les QR codes |
| `assets.py`, `icon.py`, `droid.py` | pages SVG, couvertures, icônes web et Android |
| `cells.py`, `frgrid.py` | position des cases (arabe/anglais, puis français) |
| `seg.py` | découpe chaque MP3 en segments séparés par des silences |
| `asr.py` | transcription locale des segments (Whisper, carte graphique) |
| `lex.py` | mots du livre et règle de décomposition expliquée p. 22 et 44 |
| `align.py`, `boxes.py`, `textpages.py` | relient segments, mots et cadres |
| `build.py` | écrit `book.json` |
| `verify.py` | contrôle : mot entendu au dernier segment contre mot écrit |
| `compare.py` | repère les mots qui diffèrent entre les éditions |

Dépendances : `pymupdf numpy pillow opencv-python-headless faster-whisper`, plus `ffmpeg`.
