package com.genestjanramirez.mymtv;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class WebFilesTest {
    private static final String WATCH = "https://genestjanramirez.com/mymtv/watch/";

    @Test
    public void onlyOurPagesMayFillTheScreen() {
        assertTrue(WebFiles.isOurs(WebFiles.START_URL));
        assertTrue(WebFiles.isOurs("https://genestjanramirez.com/mymtv/"));
        assertFalse(WebFiles.isOurs("http://genestjanramirez.com/mymtv/"));
        assertFalse(WebFiles.isOurs("https://genestjanramirez.com/"));
        assertFalse(WebFiles.isOurs("https://genestjanramirez.com/mymtv/../x"));
        assertFalse(WebFiles.isOurs("https://genestjanramirez.com/mymtv/%2e%2e/x"));
        assertFalse(WebFiles.isOurs("https://genestjanramirez.com.evil.test/mymtv/"));
        assertFalse(WebFiles.isOurs("https://genestjanramirez.com@evil.test/mymtv/"));
        assertFalse(WebFiles.isOurs("https://www.youtube.com/watch?v=x"));
        assertFalse(WebFiles.isOurs("intent://x#Intent;end"));
        assertFalse(WebFiles.isOurs(null));
    }

    @Test
    public void mapsRequestsToBundledFiles() {
        assertEquals("watch/index.html", WebFiles.assetPath(WebFiles.START_URL));
        assertEquals("watch/app.js", WebFiles.assetPath(WATCH + "app.js?v=2"));
        assertEquals("watch/catalog.gz.bin", WebFiles.assetPath(WATCH + "catalog.gz"));
        assertNull(WebFiles.assetPath("https://genestjanramirez.com/mymtv/"));
        assertNull(WebFiles.assetPath(WATCH + "../secret"));
        assertNull(WebFiles.assetPath("https://lrclib.net/api/get"));
    }

    @Test
    public void onlyAFewSitesMayBeOpenedOutside() {
        assertTrue(WebFiles.mayOpenOutside("https://www.youtube.com/watch?v=x"));
        assertTrue(WebFiles.mayOpenOutside("https://console.cloud.google.com/apis"));
        assertTrue(WebFiles.mayOpenOutside("https://www.tunemymusic.com/"));
        assertTrue(WebFiles.mayOpenOutside("HTTPS://WWW.YouTube.COM/"));
        assertTrue(WebFiles.mayOpenOutside("https://www.youtube.com:443/"));
        assertTrue(WebFiles.mayOpenOutside("https://genestjanramirez.com/mymtv/help"));
        String[] refused = {
                null, "", "http://www.youtube.com/", "https://youtube.com/",
                "https://m.youtube.com/", "https://accounts.spotify.com/",
                "https://developer.spotify.com/", "https://genestjanramirez.com/",
                "https://genestjanramirez.com/mymtv/../x",
                "https://www.youtube.com.evil.com/", "https://www.youtube.com@evil.com/",
                "https://evil.com@www.youtube.com/", "https://www.youtube.com:8443/",
                "https://www.youtube.com./", "https://evil.com\\@www.youtube.com/",
                "https://www.youtube.com\\.evil.com/", "https://evil.com/www.youtube.com",
                "https:www.youtube.com", "//www.youtube.com/",
                "intent://www.youtube.com#Intent;end", "javascript:alert(1)",
                "https://www.youtube.com/" + new String(new char[4000]).replace('\0', 'a')};
        for (String url : refused) {
            assertFalse(url, WebFiles.mayOpenOutside(url));
        }
    }

    @Test
    public void namesMimeTypes() {
        assertEquals("application/wasm", WebFiles.mime("watch/mymtv.wasm"));
        assertEquals("application/gzip", WebFiles.mime("watch/catalog.gz.bin"));
        assertEquals("text/javascript", WebFiles.mime("watch/app.js"));
        assertEquals("application/manifest+json", WebFiles.mime("watch/app.webmanifest"));
        assertNull(WebFiles.encoding("application/wasm"));
        assertEquals("utf-8", WebFiles.encoding("text/html"));
    }
}
