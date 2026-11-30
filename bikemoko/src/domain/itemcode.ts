// Unique item codes made from the category, e.g. BRK-0012 for brakes, or BRK-PC1-0012 when this device has a code.
import { getDevicePrefix } from './util';

const KNOWN: Record<string, string> = {
  bikes: 'BIK', bike: 'BIK', frames: 'FRM', frame: 'FRM', brakes: 'BRK', brake: 'BRK',
  drivetrain: 'DRV', 'tyres & tubes': 'TYR', tyres: 'TYR', tires: 'TYR', tubes: 'TUB',
  wheels: 'WHL', accessories: 'ACC', workshop: 'WRK', kits: 'KIT', suspension: 'SUS',
  cockpit: 'CKP', saddles: 'SAD', pedals: 'PED', lights: 'LGT', helmets: 'HLM', apparel: 'APP',
};

/** Three-letter prefix for a category. Unknown categories use their first three letters. */
export function categoryPrefix(category: string): string {
  const c = category.trim().toLowerCase();
  if (KNOWN[c]) return KNOWN[c];
  const letters = c.replace(/[^a-z]/g, '').toUpperCase();
  if (!letters) return 'GEN';
  return (letters + 'XXX').slice(0, 3);
}

/** Next free code for the category, checked against every existing code. */
export function nextItemCode(category: string, existing: string[], device: string = getDevicePrefix()): string {
  // With a device code set, each device numbers in its own lane (BRK-PC1-0001), so two devices offline never mint the same code.
  const prefix = categoryPrefix(category) + (device ? `-${device}` : '');
  const taken = new Set(existing.map((c) => c.toUpperCase()));
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  for (const c of taken) {
    const m = re.exec(c);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  let n = max + 1;
  while (taken.has(`${prefix}-${String(n).padStart(4, '0')}`)) n++;
  return `${prefix}-${String(n).padStart(4, '0')}`;
}

/** Any code this app makes: BRK-0012 or BRK-PC1-0012. */
export const ITEM_CODE_FORMAT = /^[A-Z]{3}(-[A-Z0-9]+)?-\d{4,}$/;
