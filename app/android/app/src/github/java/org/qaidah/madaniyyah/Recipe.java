package org.qaidah.madaniyyah;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/**
 * How to build the APK of a new version: what the installed app already has is copied, the rest is downloaded.
 * The result is the published file, byte for byte, so its hash and its signature stay valid.
 */
final class Recipe {

    private static final int FORMAT = 1;
    private static final int HASH_BYTES = 32;
    /** far above what a real APK needs (0.5 MB), but a damaged list cannot fill the memory */
    private static final int MAX_BETWEEN = 4 * 1024 * 1024;
    private static final int MAX_FILES = 65_535;
    private static final int BUFFER = 64 * 1024;
    private static final long NOWHERE = -1;

    /** known bytes between two missing parts: below this size, downloading them costs less than one more request */
    static int smallGap = 64 * 1024;

    /** Part of the new APK: known bytes, bytes of the installed APK, or bytes to download. */
    private static final class Step {

        final long start;
        final long end;
        final byte[] bytes;
        final long installedAt;

        Step(long start, long end, byte[] bytes, long installedAt) {
            this.start = start;
            this.end = end;
            this.bytes = bytes;
            this.installedAt = installedAt;
        }

        static Step missing(long start, long end) {
            return new Step(start, end, null, NOWHERE);
        }

        boolean isMissing() {
            return bytes == null && installedAt == NOWHERE;
        }
    }

    final long size;
    private final File installed;
    /** they follow each other, from 0 to size */
    private final List<Step> steps;

    private Recipe(long size, File installed, List<Step> steps) {
        this.size = size;
        this.installed = installed;
        this.steps = steps;
    }

    /** Everything is downloaded. */
    static Recipe whole(long size) {
        return new Recipe(size, null, Collections.singletonList(Step.missing(0, size)));
    }

    /** pieces: the list made by scripts/pieces.mjs, which describes its format. */
    static Recipe light(InputStream pieces, File installed, long size) throws IOException {
        Map<ByteBuffer, Long> found = PackedFiles.find(installed);
        List<Step> steps = new ArrayList<>();
        long at = 0;
        long room = MAX_BETWEEN;
        int files = 0;
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(new GZIPInputStream(pieces)))) {
            if (in.readInt() != FORMAT) throw new IOException("Unknown list of pieces");
            while (true) {
                byte[] between = new byte[length(in, Math.min(size - at, room))];
                in.readFully(between);
                room -= between.length;
                if (between.length > 0) steps.add(new Step(at, at + between.length, between, NOWHERE));
                at += between.length;
                int packed = length(in, size - at);
                if (packed == 0) break;
                if (++files > MAX_FILES) throw new IOException("Unreadable list of pieces");
                byte[] hash = new byte[HASH_BYTES];
                in.readFully(hash);
                Long place = found.get(ByteBuffer.wrap(hash));
                steps.add(new Step(at, at + packed, null, place == null ? NOWHERE : place));
                at += packed;
            }
        }
        if (at != size) throw new IOException("List of pieces for another file");
        return new Recipe(size, installed, joined(steps));
    }

    private static int length(DataInputStream in, long most) throws IOException {
        int length = in.readInt();
        if (length < 0 || length > most) throw new IOException("Unreadable list of pieces");
        return length;
    }

    /** Joins the missing parts that nearly touch, to send fewer requests. */
    private static List<Step> joined(List<Step> steps) {
        List<Step> joined = new ArrayList<>();
        int last = -1;
        for (Step step : steps) {
            if (step.isMissing() && last >= 0 && step.start - joined.get(last).end <= smallGap) {
                Step longer = Step.missing(joined.get(last).start, step.end);
                joined.subList(last, joined.size()).clear();
                joined.add(longer);
                continue;
            }
            joined.add(step);
            if (step.isMissing()) last = joined.size() - 1;
        }
        return joined;
    }

    boolean isWhole() {
        return installed == null;
    }

    long toDownload() {
        return downloadedBefore(size);
    }

    /** Among the bytes before this position, those that come from the network. */
    long downloadedBefore(long position) {
        long total = 0;
        for (Step step : steps) if (step.isMissing() && step.start < position) total += Math.min(step.end, position) - step.start;
        return total;
    }

    /** End of the missing part at this position; the position itself if the phone has what follows. */
    long missingUntil(long position) {
        for (Step step : steps) if (step.end > position) return step.isMissing() ? step.end : position;
        return position;
    }

    /** Continues the file with what the phone has, until the next missing part. */
    void copyInto(File part) throws IOException {
        long position = part.length();
        byte[] buffer = new byte[BUFFER];
        try (RandomAccessFile from = new RandomAccessFile(installed, "r"); OutputStream out = new BufferedOutputStream(new FileOutputStream(part, true), BUFFER)) {
            for (Step step : steps) {
                if (step.end <= position) continue;
                if (step.isMissing()) return;
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException("Stopped");
                int done = (int) (position - step.start);
                if (step.bytes != null) {
                    out.write(step.bytes, done, step.bytes.length - done);
                } else {
                    from.seek(step.installedAt + done);
                    for (long left = step.end - position; left > 0; ) {
                        int n = (int) Math.min(BUFFER, left);
                        from.readFully(buffer, 0, n);
                        out.write(buffer, 0, n);
                        left -= n;
                    }
                }
                position = step.end;
            }
        }
    }
}
