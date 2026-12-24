"""Removes the cover image hidden in the MP3 files (467 KB, the same everywhere) without touching the sound.

Usage : python strip_images.py app/public/audio
Other tags (title, reader) are kept. The audio stream stays identical byte for byte.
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
    """Splits the ID3v2 tag from the audio stream."""
    if data[:3] != b"ID3":
        return b"", data
    if data[3] not in (3, 4) or data[5]:
        raise ValueError(f"unsupported ID3v2.{data[3]} tag (flags {data[5]:#x})")
    end = HEADER + syncsafe(data[6:10])
    return data[:end], data[end:]


def without_images(tag: bytes) -> bytes:
    if not tag:
        return tag
    size_of = syncsafe if tag[3] == 4 else lambda raw: int.from_bytes(raw, "big")
    frames, at = b"", HEADER
    while at + HEADER <= len(tag) and tag[at] != 0:  # a zero marks the final padding
        end = at + HEADER + size_of(tag[at + 4 : at + 8])
        if end > len(tag):
            raise ValueError("damaged ID3 tag")
        if tag[at : at + 4] != b"APIC":
            frames += tag[at:end]
        at = end
    return tag[:6] + to_syncsafe(len(frames)) + frames


def replace(path: str, content: bytes) -> None:
    """Writes next to the file, then replaces it; Windows refuses while another program reads it."""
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
                raise RuntimeError(f"check failed: {path}")
            before += len(data)
            total += len(result)
            if result != data:
                ready.append((path, result))
    # nothing is written until every file has passed the check
    for path, result in ready:
        replace(path, result)
    print(f"{len(ready)} files made lighter: {before / 1e6:.1f} -> {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main(sys.argv[1])
