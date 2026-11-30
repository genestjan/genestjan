// Writes the owner's first-run setup to the local database.
import { db } from '@/data/db';
import { DEFAULT_SETTINGS, defaultServices } from '@/data/seed';
import { saveService, saveSettings, saveStaff } from '@/data/settingsActions';
import { getDevicePrefix, setDevicePrefix } from '@/domain/util';
import type { Service, Settings, Staff } from '@/domain/types';
import { STAFF_COLORS, cleanDeviceCode, type StaffDraft } from './helpers';

export interface OwnerSetup {
  ownerId: string;
  ownerName: string;
  ownerPin: string;
  shopName: string;
  address: string;
  phone: string;
  device: string;
  team: StaffDraft[];
}

export interface Written {
  staffIds: string[];
  serviceIds: string[];
}

export const OWNER_COLOR = '#f97316';

export function buildStaff(s: OwnerSetup): Staff[] {
  const owner: Staff = { id: s.ownerId, name: s.ownerName.trim(), role: 'owner', pin: s.ownerPin, skills: [], dailyCapacityMins: 0, color: OWNER_COLOR, active: true, laborSharePct: 65 };
  const team = s.team.map<Staff>((t, i) => ({
    id: t.id, name: t.name.trim(), role: t.role, pin: t.pin, skills: [],
    dailyCapacityMins: t.role === 'mechanic' ? t.dailyCapacityMins : 0,
    color: STAFF_COLORS[i % STAFF_COLORS.length], active: true,
    laborSharePct: t.role === 'mechanic' ? t.laborSharePct : 65,
  }));
  return [owner, ...team];
}

export function buildSettings(s: OwnerSetup): Settings {
  return { ...DEFAULT_SETTINGS, shopName: s.shopName.trim() || DEFAULT_SETTINGS.shopName, address: s.address.trim(), phone: s.phone.trim() };
}

/**
 * Save staff, shop profile, device code and the default labour price list.
 * `queue` true uses the normal actions so each change waits in the outbox to sync (local-only builds).
 * With the cloud on, the first upload carries everything, so nothing is queued here: queued rows would be
 * sent before this login is the owner and be refused.
 */
export async function commitOwnerSetup(s: OwnerSetup, queue: boolean): Promise<Written> {
  const staff = buildStaff(s);
  const settings = buildSettings(s);
  const needServices = (await db.services.count()) === 0;
  const services: Service[] = needServices ? defaultServices() : [];
  if (queue) {
    for (const row of staff) await saveStaff(row); // owner first
    const { id: _id, ...rest } = settings;
    await saveSettings(rest);
    for (const sv of services) await saveService(sv);
  } else {
    await db.transaction('rw', [db.staff, db.settings, db.services], async () => {
      await db.staff.bulkPut(staff);
      await db.settings.put(settings);
      if (services.length) await db.services.bulkPut(services);
    });
  }
  setDevicePrefix(cleanDeviceCode(s.device));
  return { staffIds: staff.map((x) => x.id), serviceIds: services.map((x) => x.id) };
}

/** What was on this device before the wizard wrote anything, so an undo puts it back exactly. */
export interface Before {
  prevSettings: unknown | null;
  prevDevice: string;
}

export async function snapshotBefore(): Promise<Before> {
  return { prevSettings: (await db.settings.get('shop')) ?? null, prevDevice: getDevicePrefix() };
}

/** Undo commitOwnerSetup when the cloud said no (nothing was queued in that case). Restores the shop profile and device code. */
export async function rollbackSetup(w: Written, before: Before = { prevSettings: null, prevDevice: '' }): Promise<void> {
  await db.transaction('rw', [db.staff, db.settings, db.services], async () => {
    await db.staff.bulkDelete(w.staffIds);
    await db.services.bulkDelete(w.serviceIds);
    if (before.prevSettings) await db.settings.put(before.prevSettings as Settings);
    else await db.settings.delete('shop');
  });
  setDevicePrefix(before.prevDevice);
}
