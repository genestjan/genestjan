package com.genestjanramirez.mymtv;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class SharedTest {
    private static final String SEND = "android.intent.action.SEND";

    private static String read(byte[] bytes) throws IOException {
        return Shared.read(new ByteArrayInputStream(bytes));
    }

    @Test
    public void picksTheTextAnIntentCarries() {
        assertEquals("a song", Shared.text(SEND, " a song\n"));
        assertNull(Shared.text(SEND, "  \n "));
        assertNull(Shared.text(SEND, null));
        assertNull(Shared.text("android.intent.action.VIEW", "x"));
        assertNull(Shared.text(null, "x"));
    }

    @Test
    public void choosesBetweenFileAndText() {
        assertTrue(Shared.fileFirst("text/csv", "caption"));
        assertTrue(Shared.fileFirst("text/plain", null));
        assertTrue(Shared.fileFirst("text/plain", " "));
        assertFalse(Shared.fileFirst("text/plain", "a song"));
        assertTrue(Shared.mayRead("content"));
        assertFalse(Shared.mayRead("file"));
        assertFalse(Shared.mayRead(null));
    }

    @Test
    public void cutsLongText() {
        String full = new String(new char[Shared.MAX]).replace('\0', 'a');
        assertEquals(full, Shared.text(SEND, full + "bbb"));
        String almost = full.substring(1);
        assertEquals(almost, Shared.text(SEND, almost + "\uD83C\uDFB5"));
    }

    @Test
    public void readsTextFiles() throws IOException {
        String csv = "\tTitle,Beyonc\u00e9\n";
        assertEquals(csv, read(csv.getBytes(StandardCharsets.UTF_8)));
        assertEquals(csv, read(("\uFEFF" + csv).getBytes(StandardCharsets.UTF_8)));
        assertEquals(csv, read(("\uFEFF" + csv).getBytes(StandardCharsets.UTF_16LE)));
        assertEquals(csv, read(("\uFEFF" + csv).getBytes(StandardCharsets.UTF_16BE)));
    }

    @Test
    public void refusesOtherFiles() throws IOException {
        assertNull(read(new byte[0]));
        assertNull(read(new byte[] {'a', 0, 'b'}));
        assertNull(read(new byte[] {'a', (byte) 0xE9, 'b'}));
        assertNull(read(new byte[] {(byte) 0xFF, (byte) 0xFE, 'a'}));
        byte[] big = new byte[Shared.MAX_FILE_BYTES + 1];
        Arrays.fill(big, (byte) 'a');
        assertNull(read(big));
        assertEquals(Shared.MAX_FILE_BYTES,
                read(Arrays.copyOf(big, Shared.MAX_FILE_BYTES)).length());
    }

    @Test
    public void escapesLineSeparatorsInTheScript() {
        assertEquals("window.mymtvShare && window.mymtvShare(\"a\\u2028b\\u2029c\")",
                Shared.script("\"a" + (char) 0x2028 + "b" + (char) 0x2029 + "c\""));
    }
}
