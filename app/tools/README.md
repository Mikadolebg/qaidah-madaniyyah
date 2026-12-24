# Fabrication des données

Ces scripts transforment les PDF et les MP3 officiels en `public/data/book.json` et `public/pages/`.
Ils attendent un dossier de travail `S` contenant `dl/{ar1,en,fr}/book.pdf`, puis s'exécutent dans cet ordre :

| Script | Rôle |
|---|---|
| `list_audio.py` | liste les MP3 officiels depuis les pages visées par les QR codes |
| `strip_images.py` | retire l'image de 467 Ko cachée dans chaque MP3, sans toucher au son |
| `assets.py`, `icon.py`, `droid.py` | pages SVG, couvertures, icônes web et Android |
| `cells.py`, `frgrid.py` | position des cases (arabe/anglais, puis français) |
| `seg.py` | découpe chaque MP3 en segments séparés par des silences |
| `refine.py` | complète les débuts et fins de sons trop courts pour être vus par `seg.py` |
| `asr.py` | transcription locale des segments (Whisper, carte graphique) |
| `fix_segments.py` | sépare deux phrases collées dans l'enregistrement de la p. 20 |
| `lex.py` | mots du livre et règle de décomposition expliquée p. 22 et 44 |
| `titles.py` | phrases exactes des en-têtes et des titres, telles que lues |
| `align.py`, `boxes.py`, `textpages.py` | relient segments, mots et cadres ; un titre n'est placé que s'il est entendu |
| `build.py` | écrit `book.json` |
| `verify.py` | contrôle : mot entendu au dernier segment contre mot écrit |
| `review.py` | contrôle : chaque son contre le texte sous son cadre, et recherche de décalages |
| `reviewtext.py` | même contrôle pour les pages de texte |
| `compare.py` | repère les mots qui diffèrent entre les éditions |

Pour les 16 éditions ajoutées ensuite (PDF dans `autres-editions/`) :

| Script | Rôle |
|---|---|
| `ed.py` | liste des éditions et de leurs particularités |
| `svg17.py` | convertit les pages et extrait leurs images |
| `cluster.py`, `inkcheck.py` | regroupent les images identiques, trait par trait |
| `cells17.py`, `shift.py` | comparent chaque case au français déjà vérifié, mesurent les décalages |
| `boxes17.py`, `merge17.py` | cadres propres à chaque édition, ajoutés à `book.json` |
| `checktitles.py` | contrôle : titres et étiquettes à la bonne hauteur dans chaque édition |
| `assets17.py` | écrit `public/pages/` pour les 19 éditions |

Dépendances : `pymupdf numpy pillow opencv-python-headless faster-whisper`, plus `ffmpeg`.
