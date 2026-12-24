"""Retire l'image de couverture cachée dans les MP3 (467 Ko, la même partout) sans toucher au son.

Usage : python strip_images.py app/public/audio
Les autres étiquettes (titre, récitateur) sont gardées. Le flux audio reste identique à l'octet près.
"""
import hashlib
import os
import sys
import time

HEADER = 10
RETRIES = 20
RETRY_SECONDS = 0.5


def syncsafe(raw: bytes) -> int:
    return raw[0] << 21 | raw[1] << 14 | raw[2] << 7 | raw[3]


def to_syncsafe(size: int) -> bytes:
    return bytes(size >> shift & 0x7F for shift in (21, 14, 7, 0))


def split(data: bytes) -> tuple[bytes, bytes]:
    """Sépare l'étiquette ID3v2 du flux audio."""
    if data[:3] != b"ID3":
        return b"", data
    if data[3] not in (3, 4) or data[5]:
        raise ValueError(f"étiquette ID3v2.{data[3]} (drapeaux {data[5]:#x}) non prise en charge")
    end = HEADER + syncsafe(data[6:10])
    return data[:end], data[end:]


def without_images(tag: bytes) -> bytes:
    if not tag:
        return tag
    size_of = syncsafe if tag[3] == 4 else lambda raw: int.from_bytes(raw, "big")
    frames, at = b"", HEADER
    while at + HEADER <= len(tag) and tag[at] != 0:  # un zéro marque le remplissage final
        end = at + HEADER + size_of(tag[at + 4 : at + 8])
        if end > len(tag):
            raise ValueError("étiquette ID3 abîmée")
        if tag[at : at + 4] != b"APIC":
            frames += tag[at:end]
        at = end
    return tag[:6] + to_syncsafe(len(frames)) + frames


def replace(path: str, content: bytes) -> None:
    """Écrit à côté puis remplace ; Windows refuse tant qu'un autre programme lit le fichier."""
    temporary = path + ".tmp"
    with open(temporary, "wb") as file:
        file.write(content)
    for attempt in range(RETRIES):
        try:
            os.replace(temporary, path)
            return
        except PermissionError:
            if attempt == RETRIES - 1:
                os.remove(temporary)
                raise
            time.sleep(RETRY_SECONDS)


def main(root: str) -> None:
    ready, before, total = [], 0, 0
    for folder, _, names in os.walk(root):
        for name in sorted(names):
            if not name.endswith(".mp3"):
                continue
            path = os.path.join(folder, name)
            with open(path, "rb") as file:
                data = file.read()
            tag, sound = split(data)
            result = without_images(tag) + sound
            again_tag, again_sound = split(result)
            if hashlib.sha256(again_sound).digest() != hashlib.sha256(sound).digest() or b"APIC" in again_tag:
                raise RuntimeError(f"contrôle raté : {path}")
            before += len(data)
            total += len(result)
            if result != data:
                ready.append((path, result))
    # rien n'est écrit tant que tous les fichiers n'ont pas passé le contrôle
    for path, result in ready:
        replace(path, result)
    print(f"{len(ready)} fichiers allégés : {before / 1e6:.1f} -> {total / 1e6:.1f} Mo")


if __name__ == "__main__":
    main(sys.argv[1])
