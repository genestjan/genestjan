package com.genestjanramirez.mymtv;

import android.content.res.AssetManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * Answers /mymtv/watch/ requests from the APK while offline mode is on. The page keeps its
 * https origin. Used by both the WebView and its service worker, on background threads.
 */
final class BundledSite {
    static volatile boolean active;

    private BundledSite() {
    }

    /** Null means "let the network handle it". */
    static WebResourceResponse respond(AssetManager assets, WebResourceRequest request) {
        if (!active || !"GET".equalsIgnoreCase(request.getMethod())) {
            return null;
        }
        String path = WebFiles.assetPath(request.getUrl().toString());
        if (path == null) {
            return null;
        }
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        String mime = WebFiles.mime(path);
        try {
            return new WebResourceResponse(mime, WebFiles.encoding(mime), 200, "OK", headers,
                    assets.open(path));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                    new ByteArrayInputStream(new byte[0]));
        }
    }
}
