package com.genestjanramirez.mymtv;

import android.content.Intent;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/** What another app may hand to the page, and how it gets there. Pure Java. */
final class Shared {
    static final int MAX = 2_000_000;
    static final int MAX_FILE_BYTES = 2_000_000;

    private Shared() {
    }

    /** The text an intent carries for the page, or null if it carries none. */
    static String text(String action, CharSequence extraText) {
        return Intent.ACTION_SEND.equals(action) && extraText != null
                ? cut(extraText.toString()) : null;
    }

    /**
     * Whether a SEND is about its file rather than its text. Text beside a CSV is a caption;
     * in a plain text share the text is the thing.
     */
    static boolean fileFirst(String type, CharSequence extraText) {
        return !"text/plain".equals(type) || text(Intent.ACTION_SEND, extraText) == null;
    }

    /** Only through a provider: a file:// path could name our own private files. */
    static boolean mayRead(String scheme) {
        return "content".equals(scheme);
    }

    /** A shared file as text, or null if it is too big, empty or not text. */
    static String read(InputStream in) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        for (int n = in.read(chunk); n >= 0; n = in.read(chunk)) {
            if (bytes.size() + n > MAX_FILE_BYTES) {
                return null;
            }
            bytes.write(chunk, 0, n);
        }
        return decode(bytes.toByteArray());
    }

    /** UTF-8, or UTF-16 when it starts with a byte order mark. */
    private static String decode(byte[] b) {
        boolean utf16 = b.length >= 2
                && (b[0] == (byte) 0xFF && b[1] == (byte) 0xFE
                        || b[0] == (byte) 0xFE && b[1] == (byte) 0xFF);
        Charset charset = utf16 ? StandardCharsets.UTF_16 : StandardCharsets.UTF_8;
        try {
            // A new decoder reports bad input instead of replacing it.
            String text = charset.newDecoder().decode(ByteBuffer.wrap(b)).toString();
            if (!utf16 && !text.isEmpty() && text.charAt(0) == 0xFEFF) {
                text = text.substring(1);
            }
            // Not trimmed: a leading tab is an empty first column.
            return text.indexOf(0) >= 0 || text.trim().isEmpty() ? null : text;
        } catch (CharacterCodingException e) {
            return null;
        }
    }

    private static String cut(String text) {
        String trimmed = text.trim();
        if (trimmed.length() > MAX) {
            // Never half of a two-char character (emoji).
            int end = Character.isHighSurrogate(trimmed.charAt(MAX - 1)) ? MAX - 1 : MAX;
            trimmed = trimmed.substring(0, end);
        }
        return trimmed.isEmpty() ? null : trimmed;
    }

    /**
     * The script that passes the text on. It takes the output of JSONObject.quote (Android only,
     * so not called here), which may leave the two separators that end a line in old JavaScript.
     */
    static String script(String quoted) {
        // As char codes: the compiler would turn a unicode escape here into a real line break.
        String safe = quoted.replace(String.valueOf((char) 0x2028), "\\u2028")
                .replace(String.valueOf((char) 0x2029), "\\u2029");
        return "window.mymtvShare && window.mymtvShare(" + safe + ")";
    }
}
