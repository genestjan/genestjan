package com.genestjanramirez.mymtv;

import java.util.Locale;

/** Tells a BYD head unit from a phone, tablet or TV box by its build names. Pure Java. */
final class DeviceKind {
    private DeviceKind() {
    }

    /** True if any of MANUFACTURER, BRAND, MODEL or PRODUCT mentions BYD or DiLink. */
    static boolean namesACar(String... buildNames) {
        for (String name : buildNames) {
            if (name != null) {
                String lower = name.toLowerCase(Locale.ROOT);
                if (lower.contains("byd") || lower.contains("dilink")) {
                    return true;
                }
            }
        }
        return false;
    }
}
