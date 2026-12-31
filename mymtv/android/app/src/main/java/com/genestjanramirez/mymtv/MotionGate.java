package com.genestjanramirez.mymtv;

/**
 * Decides whether the car is moving, from GPS speed alone.
 * Moving at 8 km/h or more; stopped after 5 s of fixes below 3 km/h.
 * Keeps no position. Pure Java so it can be unit tested.
 */
final class MotionGate {
    static final float START_KMH = 8f;
    static final float STOP_KMH = 3f;
    static final long STOP_AFTER_MS = 5_000;
    /** A longer silence than this breaks a run of slow fixes: silence is not evidence of stopping. */
    static final long MAX_FIX_GAP_MS = 3_000;
    /** A "moving" verdict older than this is dropped when the app comes back to the screen. */
    static final long STALE_MS = 60_000;

    private boolean moving;
    private long slowSince = -1;
    private long lastFix = -1;

    /** Feed one speed reading (metres per second, monotonic time). Returns isMoving(). */
    boolean update(float metresPerSecond, long timeMs) {
        float kmh = metresPerSecond * 3.6f;
        if (lastFix >= 0 && timeMs - lastFix > MAX_FIX_GAP_MS) {
            slowSince = -1;
        }
        lastFix = timeMs;
        // Small tolerance so that exactly 8 km/h counts despite float rounding.
        if (kmh >= START_KMH - 0.001f) {
            moving = true;
            slowSince = -1;
        } else if (moving && kmh < STOP_KMH) {
            if (slowSince < 0) {
                slowSince = timeMs;
            } else if (timeMs - slowSince >= STOP_AFTER_MS) {
                moving = false;
                slowSince = -1;
            }
        } else {
            slowSince = -1;
        }
        return moving;
    }

    /** Call when updates restart after a pause, so an old verdict cannot stick (underground car park). */
    boolean expire(long nowMs) {
        slowSince = -1;
        if (lastFix < 0 || nowMs - lastFix > STALE_MS) {
            moving = false;
        }
        return moving;
    }

    /** Forget everything: watching was switched off. */
    void reset() {
        moving = false;
        slowSince = -1;
        lastFix = -1;
    }

    boolean isMoving() {
        return moving;
    }
}
