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
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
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
    private static final String RESULT = "org.qaidah.madaniyyah.INSTALL_RESULT";
    private static final Pattern VERSION = Pattern.compile("\\d{1,3}\\.\\d{1,2}\\.\\d{1,2}");
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
    private static final int COPY_BUFFER = 256 * 1024;

    private final ExecutorService checks = Executors.newSingleThreadExecutor();
    private final ExecutorService downloads = Executors.newSingleThreadExecutor();
    /** install request Android has not answered yet */
    private volatile PluginCall installing;
    private volatile int session = -1;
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
        if (apk(installedVersion()).delete()) Logger.info("Update file deleted");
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
                answer.put("manifest", Download.text(MANIFEST));
                answer.put("metered", metered());
                call.resolve(answer);
            } catch (Exception e) {
                call.reject("Version not read", e);
            }
        });
    }

    /** Tells whether this version is already downloaded; other files are deleted. */
    @PluginMethod
    public void prepared(PluginCall call) {
        String version = call.getString("version", "");
        File[] files = folder().listFiles();
        if (files != null) {
            for (File file : files) if (!file.getName().startsWith(version + ".apk")) file.delete();
        }
        JSObject answer = new JSObject();
        answer.put("ready", VERSION.matcher(version).matches() && apk(version).exists());
        call.resolve(answer);
    }

    @PluginMethod
    public void download(PluginCall call) {
        String version = call.getString("version", "");
        String sha256 = call.getString("sha256", "");
        long size = call.getData().optLong("size");
        boolean wifiOnly = call.getBoolean("wifiOnly", true);
        if (!VERSION.matcher(version).matches() || !SHA256.matcher(sha256).matches() || size <= 0) {
            call.reject("Unreadable version");
            return;
        }
        downloads.execute(() -> {
            // two downloads never write the same file, even if the app was reopened
            synchronized (Download.class) {
                try {
                    File target = apk(version);
                    if (!target.exists()) Download.file(RELEASES + "/download/v" + version + "/" + APK, target, size, sha256, () -> !wifiOnly || !metered(), progress(size));
                    call.resolve();
                } catch (Exception e) {
                    call.reject("Download failed", e);
                }
            }
        });
    }

    private Download.Progress progress(long size) {
        long[] last = { -1 };
        return (done) -> {
            long percent = (100 * done) / size;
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
        File apk = apk(call.getString("version", ""));
        installing = call;
        downloads.execute(() -> {
            try {
                send(apk);
            } catch (Exception e) {
                installing = null;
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

    private File apk(String version) {
        return new File(folder(), version + ".apk");
    }

    private File folder() {
        File folder = new File(getContext().getNoBackupFilesDir(), "updates");
        if (!folder.isDirectory() && !folder.mkdirs()) Logger.warn("Update folder not created");
        return folder;
    }
}
