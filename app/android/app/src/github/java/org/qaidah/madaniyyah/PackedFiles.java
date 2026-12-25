package org.qaidah.madaniyyah;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

/** Finds the files packed in an APK by their content, whatever their name or place. */
final class PackedFiles {

    private static final int END_SIGNATURE = 0x06054b50;
    private static final int END_BYTES = 22;
    private static final int ENTRY_SIGNATURE = 0x02014b50;
    private static final int ENTRY_BYTES = 46;
    private static final int LOCAL_BYTES = 30;
    private static final int BUFFER = 64 * 1024;

    private PackedFiles() {}

    /** SHA-256 of each packed content, and where it starts in the APK. */
    static Map<ByteBuffer, Long> find(File apk) throws IOException {
        Map<ByteBuffer, Long> found = new HashMap<>();
        MessageDigest digest = Download.sha256();
        byte[] buffer = new byte[BUFFER];
        try (RandomAccessFile file = new RandomAccessFile(apk, "r")) {
            ByteBuffer end = read(file, file.length() - END_BYTES, END_BYTES);
            if (end.getInt(0) != END_SIGNATURE) throw new IOException("Not an APK, or one that ends with a comment");
            ByteBuffer list = read(file, unsigned(end.getInt(16)), end.getInt(12));
            int at = 0;
            for (int left = unsigned(end.getShort(10)); left > 0; left--) {
                if (list.getInt(at) != ENTRY_SIGNATURE) throw new IOException("Unreadable list of files");
                long local = unsigned(list.getInt(at + 42));
                ByteBuffer header = read(file, local, LOCAL_BYTES);
                long start = local + LOCAL_BYTES + unsigned(header.getShort(26)) + unsigned(header.getShort(28));
                file.seek(start);
                for (long rest = unsigned(list.getInt(at + 20)); rest > 0; ) {
                    int n = (int) Math.min(BUFFER, rest);
                    file.readFully(buffer, 0, n);
                    digest.update(buffer, 0, n);
                    rest -= n;
                }
                found.put(ByteBuffer.wrap(digest.digest()), start);
                at += ENTRY_BYTES + unsigned(list.getShort(at + 28)) + unsigned(list.getShort(at + 30)) + unsigned(list.getShort(at + 32));
            }
        }
        return found;
    }

    private static ByteBuffer read(RandomAccessFile file, long from, int length) throws IOException {
        if (from < 0 || length < 0 || from + length > file.length()) throw new IOException("Unreadable APK");
        byte[] bytes = new byte[length];
        file.seek(from);
        file.readFully(bytes);
        return ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
    }

    private static int unsigned(short value) {
        return value & 0xffff;
    }

    private static long unsigned(int value) {
        return value & 0xffffffffL;
    }
}
