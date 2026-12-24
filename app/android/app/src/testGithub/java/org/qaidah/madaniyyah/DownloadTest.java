package org.qaidah.madaniyyah;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class DownloadTest {

    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private final byte[] content = new byte[300_000];
    private TinyServer server;
    private File target;
    private String sha256;

    @Before
    public void start() throws IOException {
        Download.retryMs = 1;
        new Random(7).nextBytes(content);
        File original = folder.newFile();
        Files.write(original.toPath(), content);
        sha256 = Download.sha256(original);
        target = new File(folder.getRoot(), "1.0.1.apk");
        server = new TinyServer(content);
    }

    @After
    public void stop() throws IOException {
        server.close();
    }

    private void fetch(String path) throws IOException {
        Download.file(server.url(path), target, content.length, sha256, () -> true, (done) -> {});
    }

    @Test
    public void suitLaRedirectionDeGithub() throws IOException {
        fetch("/moved");
        assertArrayEquals(content, Files.readAllBytes(target.toPath()));
        assertFalse(new File(target.getPath() + ".part").exists());
    }

    @Test
    public void reprendApresUneCoupure() throws IOException {
        server.cuts = new int[] { 100_000, 50_000 };
        fetch("/apk");
        assertArrayEquals(content, Files.readAllBytes(target.toPath()));
        assertEquals(Arrays.asList(null, "bytes=100000-", "bytes=150000-"), server.ranges);
    }

    @Test
    public void reprendUnFichierCommenceUneAutreFois() throws IOException {
        Files.write(new File(target.getPath() + ".part").toPath(), Arrays.copyOf(content, 200_000));
        fetch("/apk");
        assertArrayEquals(content, Files.readAllBytes(target.toPath()));
        assertEquals(Arrays.asList("bytes=200000-"), server.ranges);
    }

    @Test
    public void recommenceSiLeServeurNeSaitPasReprendre() throws IOException {
        server.cuts = new int[] { 100_000 };
        server.canResume = false;
        fetch("/apk");
        assertArrayEquals(content, Files.readAllBytes(target.toPath()));
    }

    @Test
    public void refuseEtEffaceUnFichierDifferent() {
        assertThrows(IOException.class, () -> Download.file(server.url("/apk"), target, content.length, sha256.replace(sha256.charAt(0), 'z'), () -> true, (done) -> {}));
        assertThrows(IOException.class, () -> Download.file(server.url("/apk"), target, content.length - 10, sha256, () -> true, (done) -> {}));
        assertFalse(target.exists());
        assertFalse(new File(target.getPath() + ".part").exists());
    }

    @Test
    public void abandonneQuandRienNarrive() {
        assertThrows(IOException.class, () -> fetch("/absent"));
        server.cuts = new int[] { 10, 0, 0, 0, 0, 0 };
        assertThrows(IOException.class, () -> fetch("/apk"));
        assertTrue(new File(target.getPath() + ".part").exists()); // gardé pour la prochaine fois
    }

    @Test
    public void sarreteQuandLeWifiTombe() throws IOException {
        server.cuts = new int[] { 100_000 };
        int[] asked = { 0 };
        assertThrows(IOException.class, () -> Download.file(server.url("/apk"), target, content.length, sha256, () -> asked[0]++ == 0, (done) -> {}));
        assertEquals(1, server.ranges.size());
        assertEquals(100_000, new File(target.getPath() + ".part").length()); // la suite reprendra de là
    }

    @Test
    public void annonceLavancement() throws IOException {
        List<Long> seen = new ArrayList<>();
        Download.file(server.url("/apk"), target, content.length, sha256, () -> true, seen::add);
        assertEquals(Long.valueOf(content.length), seen.get(seen.size() - 1));
    }

    @Test
    public void litUnPetitTexteMaisRefuseUnGros() throws IOException {
        assertEquals("{\"version\":\"1.0.1\"}", Download.text(server.url("/text")));
        assertThrows(IOException.class, () -> Download.text(server.url("/apk")));
        assertThrows(IOException.class, () -> Download.text(server.url("/absent")));
    }
}
