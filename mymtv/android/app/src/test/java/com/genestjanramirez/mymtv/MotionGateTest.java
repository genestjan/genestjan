package com.genestjanramirez.mymtv;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MotionGateTest {
    private static float kmh(float v) {
        return v / 3.6f;
    }

    /** One fix per second from fromMs to toMs inclusive. */
    private static void drive(MotionGate gate, float speed, long fromMs, long toMs) {
        for (long t = fromMs; t <= toMs; t += 1000) {
            gate.update(kmh(speed), t);
        }
    }

    private static MotionGate moving() {
        MotionGate gate = new MotionGate();
        gate.update(kmh(30), 0);
        return gate;
    }

    @Test
    public void startsStopped() {
        assertFalse(new MotionGate().isMoving());
    }

    @Test
    public void movesFromEightKmh() {
        MotionGate gate = new MotionGate();
        assertFalse(gate.update(kmh(7.9f), 0));
        assertTrue(gate.update(kmh(8), 1000));
    }

    @Test
    public void stopsOnlyAfterFiveSlowSeconds() {
        MotionGate gate = moving();
        drive(gate, 0, 1000, 5000);
        assertTrue(gate.isMoving());
        assertFalse(gate.update(0, 6000));
    }

    @Test
    public void crawlingBetweenThresholdsStaysMoving() {
        MotionGate gate = moving();
        drive(gate, 5, 1000, 20000);
        assertTrue(gate.isMoving());
    }

    @Test
    public void speedingUpRestartsTheStopTimer() {
        MotionGate gate = moving();
        drive(gate, 0, 1000, 4000);
        gate.update(kmh(4), 5000);
        drive(gate, 0, 6000, 10000);
        assertTrue(gate.isMoving());
        assertFalse(gate.update(0, 11000));
    }

    @Test
    public void silenceIsNotStopping() {
        MotionGate gate = moving();
        gate.update(0, 1000);
        assertTrue(gate.update(0, 30000));
    }

    @Test
    public void oldVerdictExpiresOnReturn() {
        MotionGate gate = moving();
        assertTrue(gate.expire(MotionGate.STALE_MS));
        assertFalse(gate.expire(MotionGate.STALE_MS + 1));
    }

    @Test
    public void switchingOffForgetsTheVerdict() {
        MotionGate gate = moving();
        gate.reset();
        assertFalse(gate.isMoving());
    }
}
