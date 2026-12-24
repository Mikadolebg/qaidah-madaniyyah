package org.qaidah.madaniyyah;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Downloads that resume where they stopped, then check the size and the hash. */
final class Download {

    interface Progress {
        void at(long done);
    }

    interface Network {
        boolean allowed();
    }

    private static final int TIMEOUT_MS = 20_000;
    private static final int BUFFER = 64 * 1024;
    private static final int MAX_TEXT = 16 * 1024;
    private static final int MAX_FAILURES = 4;

    /** delay between two tries; tests shorten it */
    static long retryMs = 1500;

    private Download() {}

    /** Small text file; an abnormally long one is refused. */
    static String text(String url) throws IOException {
        HttpURLConnection connection = open(url);
        try {
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[4096];
                for (int n; (n = in.read(buffer)) != -1; ) {
                    out.write(buffer, 0, n);
                    if (out.size() > MAX_TEXT) throw new IOException("Text too long");
                }
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            connection.disconnect();
        }
    }

    /** target only appears once complete and checked; until then the file is named ".part". */
    static void file(String url, File target, long size, String sha256, Network network, Progress progress) throws IOException {
        File part = new File(target.getPath() + ".part");
        int failures = 0;
        while (part.length() < size) {
            // Wi-Fi may have dropped between two tries
            if (!network.allowed()) throw new IOException("Metered network: download postponed");
            long before = part.length();
            IOException problem = null;
            try {
                receive(url, part, size, progress);
            } catch (InterruptedIOException e) {
                if (Thread.currentThread().isInterrupted()) throw e;
                problem = e; // just a timeout
            } catch (IOException e) {
                problem = e;
            }
            if (part.length() >= size) break;
            failures = part.length() > before ? 0 : failures + 1;
            if (failures >= MAX_FAILURES) throw problem != null ? problem : new IOException("Incomplete download");
            pause();
        }
        if (part.length() != size || !sha256.equals(sha256(part))) {
            part.delete();
            throw new IOException("File differs from the published one");
        }
        if (!part.renameTo(target)) throw new IOException("File not saved");
    }

    private static void receive(String url, File part, long size, Progress progress) throws IOException {
        long from = part.length();
        HttpURLConnection connection = open(url);
        try {
            if (from > 0) connection.setRequestProperty("Range", "bytes=" + from + "-");
            int status = connection.getResponseCode();
            boolean resumed = status == HttpURLConnection.HTTP_PARTIAL;
            if (!resumed && status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            long done = resumed ? from : 0;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(part, resumed)) {
                byte[] buffer = new byte[BUFFER];
                for (int n; (n = in.read(buffer)) != -1; ) {
                    if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException("Stopped");
                    out.write(buffer, 0, n);
                    done += n;
                    if (done > size) return; // longer than announced: the final check will refuse it
                    progress.at(done);
                }
            }
        } finally {
            connection.disconnect();
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setUseCaches(false);
        // otherwise Android decompresses on the fly and the announced size means nothing
        connection.setRequestProperty("Accept-Encoding", "identity");
        return connection;
    }

    private static void pause() throws IOException {
        try {
            Thread.sleep(retryMs);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new InterruptedIOException("Stopped");
        }
    }

    static String sha256(File file) throws IOException {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[BUFFER];
            for (int n; (n = in.read(buffer)) != -1; ) digest.update(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}
