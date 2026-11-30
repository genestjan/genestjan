// Pure helpers for the first-run Setup wizard (no React, easy to test).
import { db } from '@/data/db';
import type { Role } from '@/domain/types';

/** PINs everyone guesses first. Refused for every new staff member. */
export const WEAK_PINS = ['1234', '0000', '1111'] as const;

/** Error message for one PIN, or null when it is fine. */
export function validatePin(pin: string): string | null {
  if (!/^\d{4}$/.test(pin)) return 'The PIN must be exactly 4 numbers.';
  if ((WEAK_PINS as readonly string[]).includes(pin)) return `${pin} is too easy to guess. Pick another PIN.`;
  return null;
}

/** Owner types the PIN twice. */
export function validatePinPair(pin: string, again: string): string | null {
  const bad = validatePin(pin);
  if (bad) return bad;
  if (pin !== again) return 'The two PINs are not the same. Type them again.';
  return null;
}

export type TeamRole = Exclude<Role, 'owner'>;

export interface StaffDraft {
  id: string;
  name: string;
  role: TeamRole;
  pin: string;
  /** Mechanic keeps this share of labour: 65 (shop keeps 35) or 100. */
  laborSharePct: 65 | 100;
  dailyCapacityMins: number;
}

/** First problem in the staff list, or null. Checks PIN clashes with the owner and each other. */
export function firstTeamError(ownerPin: string, rows: StaffDraft[]): string | null {
  const seen = new Set<string>([ownerPin]);
  for (const [i, r] of rows.entries()) {
    const who = r.name.trim() || `Person ${i + 1}`;
    if (!r.name.trim()) return `Person ${i + 1} needs a name, or remove that row.`;
    const bad = validatePin(r.pin);
    if (bad) return `${who}: ${bad}`;
    if (seen.has(r.pin)) return `${who}: another person already has that PIN.`;
    seen.add(r.pin);
    if (!Number.isInteger(r.dailyCapacityMins) || r.dailyCapacityMins < 0) return `${who}: daily capacity must be 0 or more minutes.`;
  }
  return null;
}

/** Device codes already used in document numbers such as R-PH1-000123 or J-PC1-000045. */
export function usedDeviceCodes(docNos: string[]): string[] {
  const out = new Set<string>();
  for (const n of docNos) {
    const m = /^[A-Z]+-([A-Z]+\d+)-\d+$/.exec(n);
    if (m) out.add(m[1]);
  }
  return [...out];
}

/** Next free code like PH1, PH2 ... (kind 'PH' for phones, 'PC' for computers). */
export function suggestDeviceCode(used: string[], kind: 'PH' | 'PC' = 'PH'): string {
  const taken = new Set(used.map((c) => c.trim().toUpperCase()));
  for (let n = 1; n < 1000; n++) if (!taken.has(`${kind}${n}`)) return `${kind}${n}`;
  return `${kind}1`;
}

/** Phones get PH codes, everything else PC. */
export const deviceKind = (ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): 'PH' | 'PC' =>
  /android|iphone|ipad|mobile/i.test(ua) ? 'PH' : 'PC';

/** Clean a device code the way setDevicePrefix does. */
export const cleanDeviceCode = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

/** True when this device has nobody who can sign in, or a cloud setup started and did not finish: the wizard must run. */
export const needsSetupFrom = (activeStaffCount: number, setupPending = false) => setupPending || activeStaffCount === 0;

export async function needsSetup(): Promise<boolean> {
  return needsSetupFrom(await db.staff.filter((s) => s.active).count(), readSetupPending() !== null);
}

// ---------- Setup-pending marker (cloud owner path) ----------
// Written BEFORE the wizard saves anything locally and removed only once the cloud said yes (or everything was undone).
// If the app closes in between, the wizard comes back at start and finishes the same upload with the same request id.

export interface SetupPending {
  /** One idempotency key for the whole wizard run: a resend after a lost answer gets the first result back. */
  idem: string;
  ownerId: string;
  /** What the wizard wrote locally (null until written). */
  written: { staffIds: string[]; serviceIds: string[] } | null;
  /** The shop profile and device code that were here before, put back if the setup is undone. */
  prevSettings: unknown | null;
  prevDevice: string;
}

const PENDING_KEY = 'bm.setupPending';

export function readSetupPending(): SetupPending | null {
  try {
    const v = localStorage.getItem(PENDING_KEY);
    return v ? (JSON.parse(v) as SetupPending) : null;
  } catch {
    return null;
  }
}

export function writeSetupPending(v: SetupPending | null): void {
  try {
    if (v) localStorage.setItem(PENDING_KEY, JSON.stringify(v));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* private mode: the wizard still works, it just cannot resume after a crash */
  }
}

/** Document numbers already on this device (after a download), to see which device codes are taken. */
export async function localDocNos(): Promise<string[]> {
  const [sales, jobs] = await Promise.all([db.sales.toArray(), db.workOrders.toArray()]);
  return [...sales.map((s) => s.receiptNo), ...jobs.map((j) => j.jobNo)];
}

export const STAFF_COLORS = ['#38bdf8', '#22c55e', '#a78bfa', '#facc15', '#f472b6', '#2dd4bf', '#fb7185', '#94a3b8'];

// ---------- Set up with the wizard (not the demo) ----------
const WIZARD_KEY = 'bm.wizardDone';
/** True once the real shop was set up (or joined) with the wizard on this device. */
export function wizardDone(): boolean {
  try {
    return localStorage.getItem(WIZARD_KEY) === '1';
  } catch {
    return false;
  }
}
export function markWizardDone(): void {
  try {
    localStorage.setItem(WIZARD_KEY, '1');
  } catch {
    /* private mode */
  }
}
