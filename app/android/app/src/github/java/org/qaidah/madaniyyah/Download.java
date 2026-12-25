package org.qaidah.madaniyyah;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Downloads that resume where they stopped, then check the size and the hash. */
final class Download {

    interface Progress {
        void at(long done, long total);
    }

    interface Network {
        boolean allowed();
    }

    /** Everything arrived, but it is not the published file. */
    static final class WrongFile extends IOException {
        WrongFile() {
            super("File differs from the published one");
        }
    }

    private static final int TIMEOUT_MS = 20_000;
    private static final int BUFFER = 64 * 1024;
    private static final int MAX_FAILURES = 4;

    /** delay between two tries; tests shorten it */
    static long retryMs = 1500;

    private Download() {}

    /** Small file kept in memory; an abnormally long one is refused. FileNotFoundException if it was never published. */
    static byte[] small(String url, int most) throws IOException {
        HttpURLConnection connection = open(url);
        try {
            int status = connection.getResponseCode();
            if (status == HttpURLConnection.HTTP_NOT_FOUND) throw new FileNotFoundException(url);
            if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[4096];
                for (int n; (n = in.read(buffer)) != -1; ) {
                    out.write(buffer, 0, n);
                    if (out.size() > most) throw new IOException("File too long");
                }
            }
            return out.toByteArray();
        } finally {
            connection.disconnect();
        }
    }

    /** target only appears once complete and checked; until then the file is named ".part". */
    static void file(String url, File target, String sha256, Recipe recipe, Network network, Progress progress) throws IOException {
        File part = new File(target.getPath() + ".part");
        int failures = 0;
        while (part.length() < recipe.size) {
            long before = part.length();
            long end = recipe.missingUntil(before);
            if (end == before) {
                recipe.copyInto(part);
                continue;
            }
            // Wi-Fi may have dropped between two tries
            if (!network.allowed()) throw new IOException("Metered network: download postponed");
            IOException problem = null;
            try {
                receive(url, part, end, recipe, progress);
            } catch (InterruptedIOException e) {
                if (Thread.currentThread().isInterrupted()) throw e;
                problem = e; // just a timeout
            } catch (IOException e) {
                problem = e;
            }
            if (part.length() >= end) {
                failures = 0;
                continue;
            }
            failures = part.length() > before ? 0 : failures + 1;
            if (failures >= MAX_FAILURES) throw problem != null ? problem : new IOException("Incomplete download");
            pause();
        }
        if (part.length() != recipe.size || !sha256.equals(sha256(part))) {
            part.delete();
            throw new WrongFile();
        }
        if (!part.renameTo(target)) throw new IOException("File not saved");
    }

    private static void receive(String url, File part, long end, Recipe recipe, Progress progress) throws IOException {
        long from = part.length();
        boolean last = end == recipe.size;
        HttpURLConnection connection = open(url);
        boolean complete = false;
        try {
            if (from > 0 || !last) connection.setRequestProperty("Range", "bytes=" + from + "-" + (last ? "" : end - 1));
            int status = connection.getResponseCode();
            boolean resumed = status == HttpURLConnection.HTTP_PARTIAL;
            if (!resumed && status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            // a server that cannot resume sends the whole file
            long done = resumed ? from : 0;
            long stop = resumed ? end : recipe.size;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(part, resumed)) {
                byte[] buffer = new byte[BUFFER];
                for (int n; done < stop && (n = in.read(buffer, 0, (int) Math.min(BUFFER, stop - done))) != -1; ) {
                    if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException("Stopped");
                    out.write(buffer, 0, n);
                    done += n;
                    progress.at(recipe.downloadedBefore(done), recipe.toDownload());
                }
                complete = done == stop;
            }
        } finally {
            if (!complete) connection.disconnect(); // otherwise the next part reuses it
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setUseCaches(false);
        connection.setRequestProperty("User-Agent", "qaidah-madaniyyah"); // the default one names the phone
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

    static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // every Android has it
        }
    }

    static String sha256(File file) throws IOException {
        MessageDigest digest = sha256();
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[BUFFER];
            for (int n; (n = in.read(buffer)) != -1; ) digest.update(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}
