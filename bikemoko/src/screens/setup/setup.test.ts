import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { useTestDb, db } from '@/data/db';
import { seedIfEmpty } from '@/data/seed';
import { getDevicePrefix } from '@/domain/util';
import { commitOwnerSetup, rollbackSetup, type OwnerSetup } from './commit';
import {
  deviceKind, firstTeamError, needsSetup, needsSetupFrom, suggestDeviceCode, usedDeviceCodes, validatePin, validatePinPair, type StaffDraft,
} from './helpers';

describe('PIN validation', () => {
  it('accepts a good PIN', () => expect(validatePin('4821')).toBeNull());
  it('refuses weak and malformed PINs', () => {
    for (const p of ['1234', '0000', '1111']) expect(validatePin(p)).toMatch(/too easy/);
    for (const p of ['', '12', '12345', 'abcd', '12 4']) expect(validatePin(p)).toMatch(/4 numbers/);
  });
  it('needs the PIN typed twice', () => {
    expect(validatePinPair('4821', '4821')).toBeNull();
    expect(validatePinPair('4821', '4822')).toMatch(/not the same/);
    expect(validatePinPair('1234', '1234')).toMatch(/too easy/);
  });
});

const row = (o: Partial<StaffDraft>): StaffDraft => ({ id: 'x', name: 'Jun', role: 'mechanic', pin: '2468', laborSharePct: 65, dailyCapacityMins: 480, ...o });

describe('team validation', () => {
  it('is fine with nobody (skip)', () => expect(firstTeamError('4821', [])).toBeNull());
  it('needs names, good PINs and no clashes', () => {
    expect(firstTeamError('4821', [row({ name: ' ' })])).toMatch(/needs a name/);
    expect(firstTeamError('4821', [row({ pin: '1111' })])).toMatch(/too easy/);
    expect(firstTeamError('4821', [row({ pin: '4821' })])).toMatch(/already has that PIN/);
    expect(firstTeamError('4821', [row({}), row({ id: 'y', name: 'Ronnie' })])).toMatch(/Ronnie.*already has that PIN/);
    expect(firstTeamError('4821', [row({}), row({ id: 'y', name: 'Ronnie', pin: '1357' })])).toBeNull();
  });
});

describe('device codes', () => {
  it('suggests the first free code', () => {
    expect(suggestDeviceCode([], 'PH')).toBe('PH1');
    expect(suggestDeviceCode(['PH1', 'PH2', 'pc1'], 'PH')).toBe('PH3');
    expect(suggestDeviceCode(['PH1', 'PH3'], 'PH')).toBe('PH2');
    expect(suggestDeviceCode(['PC1'], 'PC')).toBe('PC2');
  });
  it('reads used codes from document numbers', () => {
    expect(usedDeviceCodes(['R-PH1-000123', 'J-PC1-000045', 'R-000009', 'R-PH1-000124']).sort()).toEqual(['PC1', 'PH1']);
  });
  it('guesses phone or computer', () => {
    expect(deviceKind('Mozilla/5.0 (Linux; Android 14; Pixel) Mobile')).toBe('PH');
    expect(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('PC');
  });
});

let n = 0;
beforeEach(() => {
  useTestDb('setup' + n++);
});

describe('wizard decision', () => {
  it('pure rule', () => {
    expect(needsSetupFrom(0)).toBe(true);
    expect(needsSetupFrom(2)).toBe(false);
  });
  it('is true with no staff', async () => expect(await needsSetup()).toBe(true));
  it('is true when only inactive staff exist', async () => {
    await db.staff.add({ id: 'a', name: 'Old', role: 'owner', pin: '4821', skills: [], dailyCapacityMins: 0, color: '#fff', active: false, laborSharePct: 65 });
    expect(await needsSetup()).toBe(true);
  });
  it('is false once someone active exists, even in the demo', async () => {
    await seedIfEmpty();
    expect(await needsSetup()).toBe(false);
  });
});

const input = (): OwnerSetup => ({
  ownerId: 'owner1', ownerName: 'Rogel Bito-on', ownerPin: '4821', shopName: 'Bikemoko', address: 'GenSan', phone: '0917',
  device: 'pc1', team: [row({ id: 'm1' }), row({ id: 'c1', name: 'Ana', role: 'cashier', pin: '9753' })],
});

describe('commitOwnerSetup', () => {
  it('writes staff, settings and services and queues them for sync', async () => {
    await commitOwnerSetup(input(), true);
    expect(await needsSetup()).toBe(false);
    const staff = await db.staff.toArray();
    expect(staff.map((s) => s.name).sort()).toEqual(['Ana', 'Jun', 'Rogel Bito-on']);
    expect(staff.find((s) => s.id === 'm1')!.dailyCapacityMins).toBe(480);
    expect(staff.find((s) => s.id === 'c1')!.dailyCapacityMins).toBe(0);
    expect((await db.settings.get('shop'))!.phone).toBe('0917');
    expect(await db.services.count()).toBe(10);
    expect((await db.services.toArray())[0].laborFee % 100).toBe(0);
    expect(await db.outbox.count()).toBeGreaterThan(10);
    expect(getDevicePrefix()).toBe('PC1');
  });

  it('without queueing writes no outbox rows, and can be rolled back', async () => {
    const w = await commitOwnerSetup(input(), false);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.staff.count()).toBe(3);
    await rollbackSetup(w);
    expect(await db.staff.count()).toBe(0);
    expect(await db.services.count()).toBe(0);
    expect(await db.settings.count()).toBe(0);
    expect(await needsSetup()).toBe(true);
  });
});
