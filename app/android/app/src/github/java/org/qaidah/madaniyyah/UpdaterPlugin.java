package org.qaidah.madaniyyah;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.regex.Pattern;

/**
 * Updates from the versions published on GitHub.
 * The address is fixed, and Android refuses any file not signed with the key of the installed app.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String RELEASES = "https://github.com/Mikadolebg/qaidah-madaniyyah/releases";
    private static final String MANIFEST = RELEASES + "/latest/download/latest.json";
    private static final String APK = "qaidah-madaniyyah.apk";
    private static final String PIECES = APK + ".pieces";
    /** see scripts/problems.mjs */
    private static final String REBUILD_PROBLEM = "problem-rebuild.txt";
    private static final String INSTALL_PROBLEM = "problem-install.txt";
    private static final String RESULT = "org.qaidah.madaniyyah.INSTALL_RESULT";
    private static final Pattern VERSION = Pattern.compile("\\d{1,3}\\.\\d{1,2}\\.\\d{1,2}");
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
    private static final int COPY_BUFFER = 256 * 1024;
    private static final int MAX_MANIFEST = 16 * 1024;
    private static final int MAX_PIECES = 4 * 1024 * 1024;

    private final ExecutorService checks = Executors.newSingleThreadExecutor();
    private final ExecutorService downloads = Executors.newSingleThreadExecutor();
    /** how to build each version; reading the installed app again would take a few seconds */
    private final Map<String, Recipe> recipes = new HashMap<>();
    /** install request Android has not answered yet */
    private volatile PluginCall installing;
    private volatile int session = -1;
    private volatile String sessionVersion = "";
    /** confirmation requested by Android; it waits if the app is no longer on screen */
    private Intent confirmation;
    private boolean visible;

    private final BroadcastReceiver results = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            onInstallResult(intent);
        }
    };

    @Override
    public void load() {
        ContextCompat.registerReceiver(getContext(), results, new IntentFilter(RESULT), ContextCompat.RECEIVER_NOT_EXPORTED);
        // once installed, the downloaded version is no longer needed
        deleteFiles(installedVersion(), true);
    }

    private String installedVersion() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e); // our own package always exists
        }
    }

    @Override
    protected void handleOnResume() {
        visible = true;
        askConfirmation();
    }

    @Override
    protected void handleOnPause() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(results);
        checks.shutdownNow();
        downloads.shutdownNow();
    }

    /** Latest published version, as is: the web side reads and compares it. */
    @PluginMethod
    public void latest(PluginCall call) {
        checks.execute(() -> {
            try {
                JSObject answer = new JSObject();
                answer.put("manifest", new String(Download.small(MANIFEST, MAX_MANIFEST), StandardCharsets.UTF_8));
                answer.put("metered", metered());
                call.resolve(answer);
            } catch (Exception e) {
                call.reject("Version not read", e);
            }
        });
    }

    /** Tells whether this version is already downloaded, or how much there is to download; other files are deleted. */
    @PluginMethod
    public void prepared(PluginCall call) {
        String version = call.getString("version", "");
        long size = call.getData().optLong("size");
        if (!VERSION.matcher(version).matches() || size <= 0) {
            call.reject("Unreadable version");
            return;
        }
        checks.execute(() -> {
            try {
                deleteFiles(version, false);
                JSObject answer = new JSObject();
                boolean ready = apk(version).exists();
                answer.put("ready", ready);
                if (!ready) answer.put("download", recipe(version, size).toDownload());
                call.resolve(answer);
            } catch (Exception e) {
                call.reject("Version not prepared", e);
            }
        });
    }

    /** Deletes the files of this version, or those of all the others. */
    private void deleteFiles(String version, boolean own) {
        File[] files = folder().listFiles();
        if (files == null) return;
        for (File file : files) {
            if (file.getName().startsWith(version + ".apk") == own && !file.delete()) Logger.warn("Not deleted: " + file);
        }
    }

    /** Uses what the installed app already has; if that is not possible, everything is downloaded. */
    private Recipe recipe(String version, long size) {
        synchronized (recipes) {
            Recipe known = recipes.get(version);
            if (known != null) return known;
            Recipe recipe = Recipe.whole(size);
            File pieces = pieces(version);
            try {
                if (!pieces.exists()) save(Download.small(address(version) + PIECES, MAX_PIECES), pieces);
            } catch (FileNotFoundException e) {
                Logger.info("No list of pieces for this version");
            } catch (IOException e) {
                Logger.warn("List of pieces not received: " + e);
                return recipe; // worth another try later
            }
            if (pieces.length() > 0) {
                try (InputStream in = new FileInputStream(pieces)) {
                    recipe = Recipe.light(in, new File(getContext().getApplicationInfo().sourceDir), size);
                } catch (IOException | RuntimeException e) {
                    return giveUp(version, size, e);
                }
            }
            recipes.put(version, recipe);
            return recipe;
        }
    }

    /** The light update does not work. The list is emptied: after a restart too, the whole download goes on. */
    private Recipe giveUp(String version, long size, Exception problem) {
        Logger.warn("Light update not possible, everything will be downloaded: " + problem);
        Recipe whole = Recipe.whole(size);
        synchronized (recipes) {
            recipes.put(version, whole);
            try {
                save(new byte[0], pieces(version));
            } catch (IOException e) {
                Logger.warn("List of pieces not emptied: " + e);
            }
        }
        count(version, REBUILD_PROBLEM);
        return whole;
    }

    /**
     * Downloads a tiny file of the release, once per version. GitHub counts its downloads, which shows how many phones
     * have a problem; nothing about the phone or the user is sent.
     */
    private void count(String version, String problem) {
        File counted = new File(folder(), version + ".apk." + problem);
        try {
            checks.execute(() -> {
                try {
                    if (counted.createNewFile()) Download.small(address(version) + problem, MAX_MANIFEST);
                } catch (IOException e) {
                    Logger.info("Problem not counted: " + e);
                    counted.delete();
                }
            });
        } catch (RejectedExecutionException e) {
            Logger.info("Problem not counted: the app is closing");
        }
    }

    private static void save(byte[] content, File target) throws IOException {
        File part = new File(target.getPath() + ".part");
        try (OutputStream out = new FileOutputStream(part)) {
            out.write(content);
        }
        if (!part.renameTo(target)) throw new IOException("File not saved");
    }

    @PluginMethod
    public void download(PluginCall call) {
        String version = call.getString("version", "");
        String sha256 = call.getString("sha256", "");
        long size = call.getData().optLong("size");
        long announced = call.getData().optLong("download", size);
        boolean wifiOnly = call.getBoolean("wifiOnly", true);
        if (!VERSION.matcher(version).matches() || !SHA256.matcher(sha256).matches() || size <= 0) {
            call.reject("Unreadable version");
            return;
        }
        downloads.execute(() -> {
            // two downloads never write the same file, even if the app was reopened
            synchronized (Download.class) {
                try {
                    if (!apk(version).exists()) fetch(version, size, sha256, wifiOnly ? 0 : announced);
                    call.resolve();
                } catch (Exception e) {
                    call.reject("Download failed", e);
                }
            }
        });
    }

    /** agreed: how much the user accepted to download on mobile data. */
    private void fetch(String version, long size, String sha256, long agreed) throws IOException {
        Recipe recipe = recipe(version, size);
        try {
            build(version, sha256, recipe, agreed);
        } catch (Download.WrongFile | RuntimeException e) {
            if (recipe.isWhole()) throw e;
            build(version, sha256, giveUp(version, size, e), agreed);
        }
    }

    private void build(String version, String sha256, Recipe recipe, long agreed) throws IOException {
        boolean anyNetwork = recipe.toDownload() <= agreed;
        Download.file(address(version) + APK, apk(version), sha256, recipe, () -> anyNetwork || !metered(), progress());
    }

    private Download.Progress progress() {
        long[] last = { -1 };
        return (done, total) -> {
            long percent = (100 * done) / total;
            if (percent == last[0]) return;
            last[0] = percent;
            JSObject event = new JSObject();
            event.put("percent", percent);
            notifyListeners("progress", event);
        };
    }

    /** Answers as soon as Android takes over; a later failure arrives through the "failed" event. */
    @PluginMethod
    public void install(PluginCall call) {
        String version = call.getString("version", "");
        if (!VERSION.matcher(version).matches() || !apk(version).exists()) {
            call.reject("Version not downloaded");
            return;
        }
        if (allowed()) {
            commit(call);
            return;
        }
        try {
            Uri app = Uri.parse("package:" + getContext().getPackageName());
            startActivityForResult(call, new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app), "onPermission");
        } catch (RuntimeException e) {
            call.reject("Setting not found", "NOT_ALLOWED", e);
        }
    }

    @ActivityCallback
    private void onPermission(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (allowed()) commit(call);
        else call.reject("Install not allowed", "NOT_ALLOWED");
    }

    private boolean allowed() {
        // before Android 8, the system installer asks for permission itself
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void commit(PluginCall call) {
        String version = call.getString("version", "");
        File apk = apk(version);
        installing = call;
        sessionVersion = version;
        downloads.execute(() -> {
            try {
                send(apk);
            } catch (Exception e) {
                installing = null;
                // some phones refuse here already; an IOException is more likely a full phone
                if (e instanceof RuntimeException) count(version, INSTALL_PROBLEM);
                call.reject("Install failed", e);
            }
        });
    }

    private void send(File apk) throws IOException {
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) installer.abandonSession(old.getSessionId());
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(getContext().getPackageName());
        params.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        int id = installer.createSession(params);
        session = id;
        try {
            fill(installer, id, apk);
        } catch (IOException | RuntimeException e) {
            installer.abandonSession(id); // otherwise Android keeps the space reserved
            throw e;
        }
    }

    private void fill(PackageInstaller installer, int id, File apk) throws IOException {
        try (PackageInstaller.Session content = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = content.openWrite(APK, 0, apk.length())) {
                byte[] buffer = new byte[COPY_BUFFER];
                for (int n; (n = in.read(buffer)) != -1; ) out.write(buffer, 0, n);
                content.fsync(out);
            }
            // Android adds the result to this Intent, so it must be mutable; only we receive it
            int mutable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
            Intent result = new Intent(RESULT).setPackage(getContext().getPackageName());
            content.commit(PendingIntent.getBroadcast(getContext(), id, result, PendingIntent.FLAG_UPDATE_CURRENT | mutable).getIntentSender());
        }
    }

    private void onInstallResult(Intent intent) {
        // answer to an earlier attempt, abandoned since
        if (intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != session) return;
        PluginCall call = installing;
        installing = null;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            confirmation = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent.class);
            askConfirmation();
            if (call != null) call.resolve();
            return;
        }
        if (status == PackageInstaller.STATUS_SUCCESS || status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            if (call != null) call.resolve(); // done, or declined by the user: nothing to report
            return;
        }
        String reason = "Install refused (" + status + "): " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        Logger.error(reason);
        // a full phone is not a fault of the update
        if (status != PackageInstaller.STATUS_FAILURE_STORAGE) count(sessionVersion, INSTALL_PROBLEM);
        if (call != null) call.reject(reason);
        else notifyListeners("failed", new JSObject());
    }

    private void askConfirmation() {
        if (!visible || confirmation == null) return;
        Intent asked = confirmation;
        confirmation = null;
        getActivity().startActivity(asked);
    }

    private boolean metered() {
        ConnectivityManager network = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        return network == null || network.isActiveNetworkMetered();
    }

    private static String address(String version) {
        return RELEASES + "/download/v" + version + "/";
    }

    private File apk(String version) {
        return new File(folder(), version + ".apk");
    }

    private File pieces(String version) {
        return new File(folder(), version + ".apk.pieces");
    }

    private File folder() {
        File folder = new File(getContext().getNoBackupFilesDir(), "updates");
        if (!folder.isDirectory() && !folder.mkdirs()) Logger.warn("Update folder not created");
        return folder;
    }
}
