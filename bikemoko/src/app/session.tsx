// Who is using this device right now, their open cash shift, and the theme.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/hooks';
import type { Role, Shift, Staff } from '@/domain/types';
import { cloudConfigured, deviceLogin, LOGIN_EVENT, type DeviceLogin } from '@/data/sync';

/** `none` means nobody is signed in (or the staff row is still loading): no access to anything. */
export type SessionRole = Role | 'none';
export type SessionStatus = 'loading' | 'none' | 'in';
export type DeviceMode = 'open' | 'person' | 'unlinked';

/** Pure rule, unit tested: what the cloud login allows on this device. */
export function deviceModeFor(cloud: boolean, login: DeviceLogin | null): { mode: DeviceMode; staffId: string | null } {
  if (!cloud || !login) return { mode: 'open', staffId: null };
  if (!login.staffId || !login.role) return { mode: 'unlinked', staffId: null };
  if (login.role === 'owner') return { mode: 'open', staffId: null };
  return { mode: 'person', staffId: login.staffId };
}

interface SessionValue {
  staff: Staff | null;
  role: SessionRole;
  /** `loading` while a remembered staff member is being read from the database. */
  status: SessionStatus;
  shift: Shift | null;
  setStaffId: (id: string | null) => void;
  /** True while the first-run Setup wizard should be showing (stays on until the wizard finishes). */
  setup: boolean;
  setSetup: (on: boolean) => void;
  /**
   * How this device may be used. `open`: anyone with a PIN (local-only build, or the owner's cloud login: full switcher).
   * `person`: a staff phone or counter PC signed in with a non-owner login; only that person, no switcher.
   * `unlinked`: signed in to the cloud but the login is not linked to an active staff member; nobody until it is.
   */
  deviceMode: DeviceMode;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
}

const Ctx = createContext<SessionValue | null>(null);

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [chosenId, setStaffIdState] = useState<string | null>(() => read('bm.staff'));
  const [login, setLogin] = useState<DeviceLogin | null>(() => deviceLogin());
  useEffect(() => {
    const on = () => setLogin(deviceLogin());
    window.addEventListener(LOGIN_EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(LOGIN_EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  const lock = deviceModeFor(cloudConfigured(), login);
  // A staff phone is locked to its own person; an unlinked login lets nobody in.
  const staffId = lock.mode === 'person' ? lock.staffId : lock.mode === 'unlinked' ? null : chosenId;
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => (read('bm.theme') as 'dark' | 'light') ?? 'dark');
  const [setup, setSetup] = useState(false);
  // undefined while loading, null when the remembered person does not exist.
  // The result carries the id it was read for, so a stale result from the previous id is never trusted.
  const read1 = useLiveQuery(async () => ({ id: staffId, row: staffId ? (await db.staff.get(staffId)) ?? null : null }), [staffId]);
  const row = read1 && read1.id === staffId ? read1.row : undefined;
  const usable = row && row.active ? row : null;
  const status: SessionStatus = !staffId ? 'none' : row === undefined ? 'loading' : usable ? 'in' : 'none';
  const staff = status === 'in' ? usable : null;
  // A remembered person who was deleted or deactivated is signed out.
  useEffect(() => {
    if (lock.mode === 'open' && staffId && row !== undefined && !usable) {
      write('bm.staff', null);
      setStaffIdState(null);
    }
  }, [lock.mode, staffId, row, usable]);
  const shift =
    useLiveQuery(async () => {
      if (!staff) return null;
      const open = await db.shifts.filter((s) => s.closedAt === null).toArray();
      return open.sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0] ?? null;
    }, [staff?.id]) ?? null;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0b0d' : '#f4f3f0');
  }, [theme]);

  const value: SessionValue = {
    staff,
    role: staff?.role ?? 'none',
    status,
    shift,
    setStaffId: (id) => {
      if (lock.mode !== 'open') return; // a locked device has no switching
      write('bm.staff', id);
      setStaffIdState(id);
    },
    setup,
    setSetup,
    deviceMode: lock.mode,
    theme,
    setTheme: (t) => {
      write('bm.theme', t);
      setThemeState(t);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('SessionProvider missing');
  return v;
}
