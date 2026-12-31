package com.genestjanramirez.mymtv;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DeviceKindTest {
    @Test
    public void recognisesBydInAnyCase() {
        assertTrue(DeviceKind.namesACar("BYD", "x", "y", "z"));
        assertTrue(DeviceKind.namesACar("x", "byd", "y", "z"));
        assertTrue(DeviceKind.namesACar("x", "y", "DiLink5.0", "z"));
        assertTrue(DeviceKind.namesACar("x", "y", "z", "msm_Byd_auto"));
    }

    @Test
    public void everythingElseIsNotACar() {
        assertFalse(DeviceKind.namesACar("samsung", "google", "Pixel 8", "shiba"));
        assertFalse(DeviceKind.namesACar(null, ""));
        assertFalse(DeviceKind.namesACar());
    }
}
