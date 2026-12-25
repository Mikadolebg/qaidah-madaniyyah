package org.qaidah.madaniyyah;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.GZIPOutputStream;
import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Rebuilds new.zip from old.zip. Between the two: one file changed, two are new, one was renamed, one was deleted.
 * new.pieces comes from scripts/pieces.mjs, and tests/pieces.test.mjs checks that it stays up to date.
 */
public class RecipeTest {

    private static final int DEFAULT_GAP = Recipe.smallGap;

    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private byte[] published;
    private byte[] pieces;
    private File installed;
    private File target;
    private File part;
    private String sha256;
    private TinyServer server;

    @Before
    public void start() throws IOException {
        Download.retryMs = 1;
        Recipe.smallGap = 100;
        installed = copy("old.zip");
        File original = copy("new.zip");
        published = Files.readAllBytes(original.toPath());
        pieces = Files.readAllBytes(copy("new.pieces").toPath());
        sha256 = Download.sha256(original);
        target = new File(folder.getRoot(), "1.0.1.apk");
        part = new File(target.getPath() + ".part");
        server = new TinyServer(published);
    }

    @After
    public void stop() throws IOException {
        server.close();
        Recipe.smallGap = DEFAULT_GAP;
    }

    private File copy(String name) throws IOException {
        File file = new File(folder.getRoot(), name);
        try (InputStream in = getClass().getResourceAsStream("/" + name)) {
            Files.copy(in, file.toPath());
        }
        return file;
    }

    private Recipe light() throws IOException {
        return Recipe.light(new ByteArrayInputStream(pieces), installed, published.length);
    }

    private void fetch(Recipe recipe) throws IOException {
        Download.file(server.url("/apk"), target, sha256, recipe, () -> true, (done, total) -> {});
    }

    private long received() {
        long total = 0;
        for (String range : server.ranges) {
            String[] bounds = range.substring("bytes=".length()).split("-");
            total += Long.parseLong(bounds[1]) - Long.parseLong(bounds[0]) + 1;
        }
        return total;
    }

    @Test
    public void downloadsOnlyWhatChanged() throws IOException {
        Recipe recipe = light();
        fetch(recipe);
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
        assertFalse(part.exists());
        assertEquals(3, server.ranges.size()); // the changed file and the two new ones
        assertEquals(recipe.toDownload(), received());
        assertTrue(recipe.toDownload() < 4_000); // the renamed file is not downloaded again
    }

    @Test
    public void joinsPartsThatNearlyTouch() throws IOException {
        Recipe.smallGap = 1_000; // the two new files are only separated by a tiny known one
        fetch(light());
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
        assertEquals(2, server.ranges.size());
    }

    @Test
    public void resumesFromAnyPlace() throws IOException {
        for (int length = 0; length <= published.length; length += 97) {
            Files.write(part.toPath(), Arrays.copyOf(published, length));
            fetch(light());
            assertArrayEquals("from " + length, published, Files.readAllBytes(target.toPath()));
            assertTrue(target.delete());
        }
    }

    @Test
    public void resumesInsideAMissingPartAfterACut() throws IOException {
        server.cuts = new int[] { 20, 0, 9_999, 500 };
        fetch(light());
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
        assertEquals(6, server.ranges.size());
    }

    @Test
    public void aWholeDownloadContinuesALightOne() throws IOException {
        server.cuts = new int[] { 20, 0, 0, 0, 0 };
        assertThrows(IOException.class, () -> fetch(light()));
        long started = part.length();
        assertTrue(started > 0);
        fetch(Recipe.whole(published.length));
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
        assertEquals("bytes=" + started + "-", server.ranges.get(server.ranges.size() - 1));
    }

    @Test
    public void takesTheWholeFileFromAServerThatCannotResume() throws IOException {
        server.canResume = false;
        fetch(light());
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
        assertEquals(1, server.ranges.size());
    }

    @Test
    public void copiesWithoutNetworkButNeverDownloads() {
        assertThrows(IOException.class, () -> Download.file(server.url("/apk"), target, sha256, light(), () -> false, (done, total) -> {}));
        assertTrue(server.ranges.isEmpty());
    }

    @Test
    public void progressCountsOnlyTheDownload() throws IOException {
        List<Long> seen = new ArrayList<>();
        Recipe recipe = light();
        Download.file(server.url("/apk"), target, sha256, recipe, () -> true, (done, total) -> {
            assertEquals(recipe.toDownload(), total);
            seen.add(done);
        });
        assertEquals(Long.valueOf(recipe.toDownload()), seen.get(seen.size() - 1));
    }

    @Test
    public void anotherFileIsRefusedThenDownloadedWhole() throws IOException {
        Recipe recipe = light();
        byte[] damaged = Files.readAllBytes(installed.toPath());
        for (int i = 1_000; i < 5_000; i++) damaged[i] ^= 1; // the installed app changed after it was read
        Files.write(installed.toPath(), damaged);
        assertThrows(Download.WrongFile.class, () -> fetch(recipe));
        assertFalse(part.exists());
        assertFalse(target.exists());
        fetch(Recipe.whole(published.length));
        assertArrayEquals(published, Files.readAllBytes(target.toPath()));
    }

    @Test
    public void refusesAnUnusableListOrApp() throws IOException {
        assertThrows(IOException.class, () -> Recipe.light(new ByteArrayInputStream(pieces), installed, published.length + 1));
        assertThrows(IOException.class, () -> Recipe.light(new ByteArrayInputStream(pieces), installed, 5_000));
        assertThrows(IOException.class, () -> Recipe.light(new ByteArrayInputStream(new byte[50]), installed, published.length));
        assertThrows(IOException.class, () -> Recipe.light(new ByteArrayInputStream(Arrays.copyOf(pieces, pieces.length / 2)), installed, published.length));
        Files.write(installed.toPath(), new byte[1_000]);
        assertThrows(IOException.class, this::light);
        Files.write(installed.toPath(), new byte[3]);
        assertThrows(IOException.class, this::light);
    }

    @Test
    public void refusesAListThatWouldFillTheMemory() {
        int[] long5Mb = new int[2 + 1_250_000 + 1];
        long5Mb[0] = 1;
        long5Mb[1] = 5_000_000;
        assertThrows(IOException.class, () -> Recipe.light(list(long5Mb), installed, 5_000_000));

        int[] manyFiles = new int[1 + 70_000 * 10 + 2]; // each one: nothing before it, 1 byte, then its hash
        manyFiles[0] = 1;
        for (int i = 2; i < manyFiles.length - 2; i += 10) manyFiles[i] = 1;
        assertThrows(IOException.class, () -> Recipe.light(list(manyFiles), installed, 70_000));
    }

    private static InputStream list(int[] numbers) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (DataOutputStream out = new DataOutputStream(new BufferedOutputStream(new GZIPOutputStream(bytes)))) {
            for (int number : numbers) out.writeInt(number);
        }
        return new ByteArrayInputStream(bytes.toByteArray());
    }
}
