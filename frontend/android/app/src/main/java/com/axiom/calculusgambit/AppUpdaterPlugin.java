package com.axiom.calculusgambit;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean isDownloading = false;

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : (long) info.versionCode;

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", info.versionName != null ? info.versionName : "5.2.0");
            ret.put("packageName", ctx.getPackageName());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read app version: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Unable to open install permission settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String primaryUrl = call.getString("url", "").trim();
        final String fallbackUrl = call.getString("fallbackUrl", "").trim();
        final JSArray urlsArray = call.getArray("urls");
        final long expectedVersionCode = call.getInt("expectedVersionCode", 0);

        final List<String> candidates = new ArrayList<>();
        if (urlsArray != null) {
            for (int i = 0; i < urlsArray.length(); i++) {
                try {
                    String u = urlsArray.getString(i);
                    if (u != null) {
                        String trimmed = u.trim();
                        if (!trimmed.isEmpty() && !candidates.contains(trimmed)) {
                            candidates.add(trimmed);
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        }
        if (!primaryUrl.isEmpty() && !candidates.contains(primaryUrl)) {
            candidates.add(primaryUrl);
        }
        if (!fallbackUrl.isEmpty() && !candidates.contains(fallbackUrl)) {
            candidates.add(fallbackUrl);
        }

        if (candidates.isEmpty()) {
            call.reject("Missing APK download URL");
            return;
        }
        if (isDownloading) {
            call.reject("更新包正在下载中，请稍候");
            return;
        }

        // Check Android 8+ unknown-sources permission before downloading
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (!getContext().getPackageManager().canRequestPackageInstalls()) {
                try {
                    Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    permIntent.setData(Uri.parse("package:" + getContext().getPackageName()));
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(permIntent);
                } catch (Exception ignored) {
                }
                JSObject ret = new JSObject();
                ret.put("status", "needs_permission");
                ret.put("message", "请先开启「允许安装来自此来源的应用」，返回后再次点击一键更新");
                call.resolve(ret);
                return;
            }
        }

        isDownloading = true;
        executor.execute(() -> {
            try {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) {
                    dir = getContext().getCacheDir();
                }
                if (!dir.exists()) {
                    dir.mkdirs();
                }
                File outFile = new File(dir, "calculus-gambit-update.apk");
                if (outFile.exists()) {
                    outFile.delete();
                }

                // Parallel 256KB Range speed-probe across all mirrors so throttled nodes (e.g. 16 KB/s)
                // are bypassed immediately in favor of the fastest reachable mirror on the user's network.
                List<String> orderedCandidates = rankCandidatesBySpeed(candidates);

                Exception lastErr = null;
                boolean ok = false;

                for (int i = 0; i < orderedCandidates.size(); i++) {
                    String targetUrl = orderedCandidates.get(i);
                    boolean allowSlowFailover = (i < orderedCandidates.size() - 1);
                    try {
                        downloadFileWithRedirects(targetUrl, outFile, allowSlowFailover);
                        if (!isValidApkFile(outFile)) {
                            lastErr = new Exception("下载文件校验失败（非有效 APK 包）");
                            outFile.delete();
                            continue;
                        }
                        if (expectedVersionCode > 0) {
                            long downloadedCode = getApkVersionCode(outFile);
                            if (downloadedCode > 0 && downloadedCode < expectedVersionCode) {
                                lastErr = new Exception("镜像返回旧版本安装包 (#" + downloadedCode + " < #" + expectedVersionCode + ")，已自动切换下一源");
                                outFile.delete();
                                continue;
                            }
                        }
                        ok = true;
                        break;
                    } catch (Exception e) {
                        lastErr = e;
                        if (outFile.exists()) {
                            outFile.delete();
                        }
                    }
                }

                if (!ok) {
                    String msg = lastErr != null ? lastErr.getMessage() : "网络下载失败";
                    call.reject("更新包下载失败：" + msg);
                    return;
                }

                launchApkInstaller(outFile);
                JSObject ret = new JSObject();
                ret.put("status", "installing");
                ret.put("path", outFile.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("自动更新失败：" + e.getMessage());
            } finally {
                isDownloading = false;
            }
        });
    }

    private List<String> rankCandidatesBySpeed(List<String> candidates) {
        if (candidates.size() <= 1) {
            return candidates;
        }
        int poolSize = Math.min(candidates.size(), 5);
        ExecutorService probePool = Executors.newFixedThreadPool(poolSize);
        final long[] speeds = new long[candidates.size()];
        List<java.util.concurrent.Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            final int idx = i;
            final String u = candidates.get(i);
            futures.add(probePool.submit(() -> {
                speeds[idx] = probeMirrorSpeedBps(u);
            }));
        }
        long deadline = System.currentTimeMillis() + 3600L;
        for (java.util.concurrent.Future<?> f : futures) {
            long rem = Math.max(50L, deadline - System.currentTimeMillis());
            try {
                f.get(rem, java.util.concurrent.TimeUnit.MILLISECONDS);
            } catch (Exception ignored) {
                f.cancel(true);
            }
        }
        probePool.shutdownNow();

        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            order.add(i);
        }
        order.sort((a, b) -> Long.compare(speeds[b], speeds[a]));

        List<String> ranked = new ArrayList<>(candidates.size());
        for (int idx : order) {
            ranked.add(candidates.get(idx));
        }
        return ranked;
    }

    private long probeMirrorSpeedBps(String startUrl) {
        HttpURLConnection conn = null;
        try {
            String currentUrl = startUrl;
            int redirects = 0;
            long startedAt = System.currentTimeMillis();
            while (redirects < 5) {
                URL url = new URL(currentUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setConnectTimeout(2200);
                conn.setReadTimeout(2500);
                conn.setRequestProperty("User-Agent", "CalculusGambit-Android-Updater/5.4");
                conn.setRequestProperty("Accept-Encoding", "identity");
                conn.setRequestProperty("Range", "bytes=0-262143");
                conn.setRequestProperty("Cache-Control", "no-cache");
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.isEmpty()) return 0L;
                    currentUrl = new URL(url, loc).toExternalForm();
                    redirects++;
                    continue;
                }
                if (code != 200 && code != 206) {
                    conn.disconnect();
                    return 0L;
                }
                break;
            }
            if (conn == null) return 0L;

            byte[] buf = new byte[32768];
            long totalRead = 0;
            long maxBytes = 262144L;
            long readStart = System.currentTimeMillis();
            try (InputStream in = conn.getInputStream()) {
                int n;
                while (totalRead < maxBytes && (n = in.read(buf)) != -1) {
                    totalRead += n;
                    if (System.currentTimeMillis() - startedAt > 3000L) {
                        break;
                    }
                }
            }
            long elapsed = Math.max(1L, System.currentTimeMillis() - readStart);
            return totalRead > 0 ? (totalRead * 1000L) / elapsed : 0L;
        } catch (Exception ignored) {
            return 0L;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private void downloadFileWithRedirects(String startUrl, File outFile, boolean allowSlowFailover) throws Exception {
        String currentUrl = startUrl;
        HttpURLConnection conn = null;
        int redirects = 0;

        while (redirects < 6) {
            URL url = new URL(currentUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            // Faster failover so slow/blocked mirrors switch to the next candidate quickly
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("User-Agent", "CalculusGambit-Android-Updater/5.4");
            conn.setRequestProperty("Accept-Encoding", "identity");
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("Pragma", "no-cache");
            int code = conn.getResponseCode();

            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new Exception("重定向地址为空");
                }
                URL next = new URL(url, location);
                currentUrl = next.toExternalForm();
                redirects++;
                continue;
            }

            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("HTTP " + code);
            }
            break;
        }

        if (conn == null) {
            throw new Exception("无法建立下载连接");
        }

        long totalBytes = parseContentLength(conn);
        String sourceHost = "";
        try {
            sourceHost = new URL(startUrl).getHost();
        } catch (Exception ignored) {
        }
        final long minAcceptableSpeedBps = 120L * 1024L; // 120 KB/s sustained floor when faster mirrors remain
        final long downloadStartMs = System.currentTimeMillis();
        try (InputStream in = new BufferedInputStream(conn.getInputStream(), 65536);
             FileOutputStream fos = new FileOutputStream(outFile)) {
            byte[] buf = new byte[65536];
            long downloaded = 0;
            long windowStartBytes = 0;
            long windowStartMs = downloadStartMs;
            long lastNotify = 0;
            long smoothedSpeedBps = 0;
            int read;

            while ((read = in.read(buf)) != -1) {
                fos.write(buf, 0, read);
                downloaded += read;
                long now = System.currentTimeMillis();
                if (now - lastNotify >= 350) {
                    long windowMs = Math.max(1L, now - windowStartMs);
                    long instSpeedBps = ((downloaded - windowStartBytes) * 1000L) / windowMs;
                    smoothedSpeedBps = smoothedSpeedBps == 0
                        ? instSpeedBps
                        : (smoothedSpeedBps * 3L + instSpeedBps * 7L) / 10L;
                    if (now - windowStartMs >= 800) {
                        windowStartBytes = downloaded;
                        windowStartMs = now;
                    }
                    lastNotify = now;
                    emitProgress(downloaded, totalBytes, sourceHost, smoothedSpeedBps);

                    // Auto-failover if a mirror throttles below 120 KB/s after 5 seconds and another mirror exists
                    long totalElapsedMs = now - downloadStartMs;
                    if (allowSlowFailover && totalElapsedMs >= 5000L) {
                        long avgSpeedBps = (downloaded * 1000L) / Math.max(1L, totalElapsedMs);
                        if (avgSpeedBps < minAcceptableSpeedBps && smoothedSpeedBps < minAcceptableSpeedBps) {
                            throw new Exception("当前镜像限速过慢 (" + (avgSpeedBps / 1024L) + " KB/s)，自动切换高速源");
                        }
                    }
                }
            }
            fos.flush();
            long totalWindowMs = Math.max(1L, System.currentTimeMillis() - windowStartMs);
            long finalSpeedBps = ((downloaded - windowStartBytes) * 1000L) / totalWindowMs;
            emitProgress(
                downloaded,
                totalBytes > 0 ? totalBytes : downloaded,
                sourceHost,
                finalSpeedBps > 0 ? finalSpeedBps : smoothedSpeedBps
            );
        } finally {
            conn.disconnect();
        }
    }

    private long parseContentLength(HttpURLConnection conn) {
        String header = conn.getHeaderField("Content-Length");
        if (header != null && !header.trim().isEmpty()) {
            try {
                return Long.parseLong(header.trim());
            } catch (NumberFormatException ignored) {
            }
        }
        return conn.getContentLength();
    }

    private void emitProgress(long downloaded, long total, String sourceHost, long speedBps) {
        int pct = total > 0 ? (int) Math.min(100, (downloaded * 100L) / total) : -1;
        JSObject data = new JSObject();
        data.put("percent", pct);
        data.put("downloadedBytes", downloaded);
        data.put("totalBytes", total);
        if (sourceHost != null && !sourceHost.isEmpty()) {
            data.put("sourceHost", sourceHost);
        }
        if (speedBps > 0) {
            data.put("speedBps", speedBps);
        }
        notifyListeners("downloadProgress", data);
    }

    private boolean isValidApkFile(File file) {
        if (!file.exists() || file.length() < 512 * 1024) {
            return false;
        }
        try (FileInputStream fis = new FileInputStream(file)) {
            int b0 = fis.read();
            int b1 = fis.read();
            // APK is a ZIP archive starting with "PK" (0x50, 0x4B)
            return b0 == 0x50 && b1 == 0x4B;
        } catch (Exception e) {
            return false;
        }
    }

    private long getApkVersionCode(File apkFile) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
            if (info == null) {
                return -1;
            }
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : (long) info.versionCode;
        } catch (Exception e) {
            return -1;
        }
    }

    private void launchApkInstaller(File apkFile) {
        Context ctx = getContext();
        Uri contentUri = FileProvider.getUriForFile(
            ctx,
            ctx.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
    }
}
