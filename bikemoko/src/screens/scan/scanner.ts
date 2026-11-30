// Barcode scanning with three modes: native ML Kit (Capacitor), browser BarcodeDetector, or manual entry.
import { Capacitor } from '@capacitor/core';

export type ScanMode = 'native' | 'web' | 'manual';

interface DetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = (new (opts?: { formats?: string[] }) => DetectorLike) & { getSupportedFormats?: () => Promise<string[]> };

/** Ordinary shop barcodes only. */
export const WEB_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];

/** The wanted formats this browser can actually read (all of them when it cannot say). */
export async function supportedWebFormats(ctor: Pick<DetectorCtor, 'getSupportedFormats'>): Promise<string[]> {
  try {
    const have = await ctor.getSupportedFormats?.();
    if (have?.length) {
      const f = WEB_FORMATS.filter((x) => have.includes(x));
      if (f.length) return f;
    }
  } catch {
    /* fall through to the full list */
  }
  return WEB_FORMATS;
}

const detectorCtor = (): DetectorCtor | undefined => (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

export function scanMode(): ScanMode {
  if (Capacitor.isNativePlatform()) return 'native';
  if (detectorCtor() !== undefined && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia) return 'web';
  return 'manual';
}

/** The native scanner cannot be used on this phone (no Google scanner module, or it could not be downloaded). */
export class ScannerUnavailable extends Error {}

/** Make sure Google's scanner module is on the phone. Downloads it once if needed and waits for it to finish. */
async function ensureGoogleModule(): Promise<void> {
  const { BarcodeScanner, GoogleBarcodeScannerModuleInstallState } = await import('@capacitor-mlkit/barcode-scanning');
  try {
    if ((await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()).available) return;
    let done: (ok: boolean) => void = () => undefined;
    const finished = new Promise<boolean>((r) => { done = r; });
    const handle = await BarcodeScanner.addListener('googleBarcodeScannerModuleInstallProgress', (e) => {
      if (e.state === GoogleBarcodeScannerModuleInstallState.COMPLETED) done(true);
      else if (e.state === GoogleBarcodeScannerModuleInstallState.FAILED || e.state === GoogleBarcodeScannerModuleInstallState.CANCELED) done(false);
    });
    const timer = setTimeout(() => done(false), 90_000);
    try {
      await BarcodeScanner.installGoogleBarcodeScannerModule();
      if (!(await finished)) throw new ScannerUnavailable('The scanner could not be downloaded.');
    } finally {
      clearTimeout(timer);
      await handle.remove();
    }
  } catch (e) {
    if (e instanceof ScannerUnavailable) throw e;
    throw new ScannerUnavailable('The scanner is not available on this phone.');
  }
}

/**
 * Native full-screen scanner (Google code scanner: it needs no camera permission). Returns the code, or null if the person
 * cancelled. Throws ScannerUnavailable when it cannot run, so the caller can fall back to the web camera or typing.
 */
export async function scanNative(): Promise<string | null> {
  await ensureGoogleModule();
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning');
  try {
    const { barcodes } = await BarcodeScanner.scan({
      formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE, BarcodeFormat.Code128, BarcodeFormat.Code39, BarcodeFormat.Itf],
    });
    return barcodes[0]?.rawValue ?? null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) return null;
    throw new ScannerUnavailable('The scanner could not start.');
  }
}

/**
 * Start the browser camera in a <video> and call onCode when a barcode is seen.
 * Returns a stop function that releases the camera.
 */
export async function startWebScan(video: HTMLVideoElement, onCode: (code: string) => void): Promise<() => void> {
  const Ctor = detectorCtor();
  if (!Ctor) throw new Error('This browser cannot scan. Type the code instead.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch {
    throw new Error('Camera access is off. Allow the camera, or type the code instead.');
  }
  const release = () => {
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  let detector: DetectorLike;
  try {
    video.srcObject = stream;
    await video.play().catch(() => undefined);
    detector = new Ctor({ formats: await supportedWebFormats(Ctor) });
  } catch {
    // Anything that fails after the camera opened must still switch the camera off.
    release();
    throw new Error('The camera could not start. Type the code instead.');
  }
  let stopped = false;
  let timer = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      if (video.readyState >= 2) {
        const found = await detector.detect(video);
        if (found[0]?.rawValue && !stopped) {
          onCode(found[0].rawValue);
          return;
        }
      }
    } catch {
      /* a bad frame, try the next one */
    }
    timer = window.setTimeout(tick, 200);
  };
  timer = window.setTimeout(tick, 200);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    release();
  };
}
