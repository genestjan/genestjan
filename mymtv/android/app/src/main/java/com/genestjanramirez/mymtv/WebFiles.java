package com.genestjanramirez.mymtv;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** URL rules: what may fill the screen, and which bundled file answers which request. Pure Java. */
final class WebFiles {
    static final String HOST = "genestjanramirez.com";
    static final String START_URL = "https://" + HOST + "/mymtv/watch/?app=1";
    private static final String APP_PATH = "/mymtv/";
    private static final String WATCH_PATH = "/mymtv/watch/";
    private static final Set<String> OUTSIDE_HOSTS = new HashSet<>(Arrays.asList(
            "www.youtube.com", "console.cloud.google.com", "www.tunemymusic.com"));
    /** An enormous link would crash startActivity. */
    private static final int MAX_OUTSIDE_URL = 4_000;

    private WebFiles() {
    }

    /** The decoded path of an https URL on our host, or null for anything else. */
    private static String ourPath(String url) {
        if (url == null) {
            return null;
        }
        try {
            URI uri = new URI(url);
            String path = uri.getPath();
            boolean ours = "https".equalsIgnoreCase(uri.getScheme())
                    && HOST.equalsIgnoreCase(uri.getHost())
                    && (uri.getPort() == -1 || uri.getPort() == 443)
                    && uri.getRawUserInfo() == null
                    && path != null
                    && !path.contains("..")
                    && !path.contains("\\");
            return ours ? path : null;
        } catch (URISyntaxException e) {
            return null;
        }
    }

    /** True if the page may have this link opened in another app (the browser). */
    static boolean mayOpenOutside(String url) {
        if (url == null || url.length() > MAX_OUTSIDE_URL) {
            return false;
        }
        if (isOurs(url)) {
            return true;
        }
        try {
            URI uri = new URI(url);
            String host = uri.getHost();
            return "https".equalsIgnoreCase(uri.getScheme())
                    && host != null
                    && OUTSIDE_HOSTS.contains(host.toLowerCase(Locale.ROOT))
                    && (uri.getPort() == -1 || uri.getPort() == 443)
                    && uri.getRawUserInfo() == null;
        } catch (URISyntaxException e) {
            return false;
        }
    }

    /** True if the main frame may navigate here. */
    static boolean isOurs(String url) {
        String path = ourPath(url);
        return path != null && path.startsWith(APP_PATH);
    }

    /** Asset path ("watch/...") that stands in for the URL, or null if the URL is not under /mymtv/watch/. */
    static String assetPath(String url) {
        String path = ourPath(url);
        if (path == null || !path.startsWith(WATCH_PATH)) {
            return null;
        }
        String file = path.substring(WATCH_PATH.length());
        if (file.isEmpty() || file.endsWith("/")) {
            file += "index.html";
        }
        // See the rename in app/build.gradle.
        return "watch/" + (file.endsWith(".gz") ? file + ".bin" : file);
    }

    static String mime(String assetPath) {
        String name = assetPath.toLowerCase(Locale.ROOT);
        if (name.endsWith(".gz.bin")) {
            return "application/gzip";
        }
        switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js":
            case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "wasm": return "application/wasm";
            case "gz": return "application/gzip";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg":
            case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    /** "utf-8" for text types, null for binary ones. */
    static String encoding(String mime) {
        boolean text = mime.startsWith("text/") || mime.endsWith("json") || mime.equals("image/svg+xml");
        return text ? "utf-8" : null;
    }
}
