import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun, LogOut, MoreHorizontal, Wifi, WifiOff, ChevronsUpDown } from 'lucide-react';
import { Wordmark, Mark } from '@/brand/Logo';
import { NAV, MOBILE_TABS, SCAN_ICON, navFor, routeAllowed, homeFor } from './nav';
import { useSession } from './session';
import { useStaffLoaded } from '@/data/hooks';
import { cx, Modal, Button, toast } from '@/ui/kit';
import type { Staff } from '@/domain/types';
import { JoinCodeForm } from './JoinCode';

const ROLE_ORDER: Staff['role'][] = ['owner', 'cashier', 'advisor', 'mechanic', 'warehouse'];

const ROLE_LABEL: Record<Staff['role'], string> = {
  owner: 'Owner',
  cashier: 'Cashier',
  advisor: 'Service advisor',
  mechanic: 'Mekaniko',
  warehouse: 'Warehouse',
};

function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true);
    const b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  return on;
}

/** Readable initials: near-black on light staff colours, white on dark ones (staff colours come from data). */
export function initialsColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.35 ? '#111111' : '#ffffff';
}

export function Avatar({ staff, size = 36 }: { staff: Pick<Staff, 'name' | 'color'> | null; size?: number }) {
  const initials = (staff?.name ?? '?').replace(/\(.*\)/, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const bg = staff?.color ?? '#555555';
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-display text-sm font-bold" style={{ width: size, height: size, background: bg, color: initialsColor(bg) }}>
      {initials}
    </span>
  );
}

/** Quick user switch with a 4-digit PIN. Only on an open device (local-only build or the owner's login). */
export function StaffSwitcher({ open, onClose, locked = false }: { open: boolean; onClose: () => void; /** Nobody is signed in: the sheet cannot be dismissed. */ locked?: boolean }) {
  const all = useStaffLoaded();
  const loaded = all !== undefined;
  const { setStaffId, setSetup, deviceMode } = useSession();
  // Someone without a PIN on this device (PINs only reach the owner's devices) cannot be picked.
  const staff = (all ?? [])
    .filter((s) => s.active && /^\d{4}$/.test(s.pin ?? ''))
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name));
  const [pick, setPick] = useState<Staff | null>(null);
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (!open) {
      setPick(null);
      setPin('');
    }
  }, [open]);
  // Never show an empty sheet: with nobody to choose, send the person to the Setup wizard.
  // Only once the staff list has really loaded: while it loads, an empty list means nothing.
  const nobody = loaded && (all ?? []).filter((s) => s.active).length === 0;
  useEffect(() => {
    if (open && nobody && deviceMode === 'open') {
      onClose();
      setSetup(true);
    }
  }, [open, nobody, onClose, setSetup, deviceMode]);
  // With nobody signed in the sheet cannot be closed (Esc, backdrop and the close button all do nothing).
  const close = locked ? () => undefined : onClose;
  useEffect(() => {
    if (pick && pin.length === 4) {
      setPin('');
      if (pin === pick.pin) {
        setStaffId(pick.id);
        toast.ok(`Welcome, ${pick.name.split(' ')[0]}`);
        onClose();
      } else {
        toast.bad('Wrong PIN');
      }
    }
  }, [pin, pick, setStaffId, onClose]);

  if (deviceMode === 'unlinked') {
    return (
      <Modal open={open} onClose={close} title="Link this device">
        <p className="mb-4 text-sm text-muted">
          This device is signed in to the shop cloud, but the login is not linked to a person yet (or that person was switched off). Ask the owner for a code.
        </p>
        <JoinCodeForm onLinked={(r) => toast.ok(`Welcome, ${(r.name ?? '').split(' ')[0] || 'back'}`)} />
      </Modal>
    );
  }
  if (deviceMode === 'person') {
    return (
      <Modal open={open && locked} onClose={close} title="Getting your details">
        <p className="text-sm text-muted">This device belongs to one person. Their details are still downloading. Keep the app open and connected to the internet.</p>
      </Modal>
    );
  }

  return (
    <Modal open={open && loaded && !nobody} onClose={close} title={pick ? `Enter PIN for ${pick.name}` : 'Who is using this device?'}>
      {!pick ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {staff.map((s) => (
            <button key={s.id} onClick={() => setPick(s)} className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-raised p-4 transition hover:border-brand/50">
              <Avatar staff={s} size={48} />
              <div className="text-center">
                <div className="text-sm font-semibold leading-tight">{s.name}</div>
                <div className="text-xs text-faint">{ROLE_LABEL[s.role]}</div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-[280px] pb-2">
          <div className="mb-5 flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cx('h-3.5 w-3.5 rounded-full transition', i < pin.length ? 'scale-110 bg-brand' : 'bg-line')} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].map((k) =>
              k === 'ok' ? (
                <span key={k} />
              ) : (
                <button
                  key={k}
                  onClick={() => (k === 'back' ? (pin ? setPin(pin.slice(0, -1)) : setPick(null)) : setPin((p) => (p + k).slice(0, 4)))}
                  className="num h-16 rounded-2xl border border-line bg-raised font-display text-2xl font-semibold transition active:scale-95 active:bg-brand-soft"
                >
                  {k === 'back' ? '⌫' : k}
                </button>
              ),
            )}
          </div>
          <p className="mt-4 text-center text-xs text-faint">Type your own 4-number PIN.</p>
        </div>
      )}
    </Modal>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { staff, role, status, theme, setTheme, deviceMode } = useSession();
  const [switching, setSwitching] = useState(false);
  // Staff phones and counter PCs signed in with their own login belong to that one person: no switching.
  const canSwitch = deviceMode === 'open';
  const startSwitch = () => canSwitch && setSwitching(true);
  const [more, setMore] = useState(false);
  const online = useOnline();
  const nav = useNavigate();
  const loc = useLocation();
  const items = navFor(role);

  // Nobody signed in: the PIN sheet is up and cannot be closed. While a remembered person is still loading, nothing shows.
  const locked = status === 'none';
  useEffect(() => {
    if (!locked) setSwitching(false);
  }, [locked]);
  // Route guard: a role only reaches the screens its menu offers. Anything else goes to that role's home.
  const allowed = status === 'in' && routeAllowed(role, loc.pathname);
  useEffect(() => {
    if (status === 'in' && !allowed) nav(homeFor(role), { replace: true });
  }, [status, allowed, role, nav]);

  // Alt+1..9 jumps between sections on the counter PC.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const it = items.find((i) => i.key === e.key);
      if (it) {
        e.preventDefault();
        nav(it.to);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [items, nav]);

  useEffect(() => setMore(false), [loc.pathname]);
  // --nav-h on <html>: the phone bottom bar's height (0 when hidden), for anything that must sit above it.
  useEffect(() => {
    const el = document.getElementById('bottom-nav');
    const set = () => document.documentElement.style.setProperty('--nav-h', `${el?.offsetHeight ?? 0}px`);
    set();
    window.addEventListener('resize', set);
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(set) : null;
    if (ro && el) ro.observe(el);
    return () => {
      window.removeEventListener('resize', set);
      ro?.disconnect();
    };
  }, [role]);

  const groups = ['Sell', 'Workshop', 'Stock', 'Shop'] as const;
  const tabs = (role === 'none' ? [] : MOBILE_TABS[role]).map((to) => NAV.find((n) => n.to === to)!).filter(Boolean);

  return (
    <div className="grain flex h-full">
      {/* Desktop sidebar */}
      <aside className="no-print hidden w-[248px] shrink-0 flex-col border-r border-line bg-surface/70 backdrop-blur lg:flex">
        <div className="px-5 pb-4 pt-5">
          <Wordmark />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {groups.map((g) => {
            const gi = items.filter((i) => i.group === g);
            if (!gi.length) return null;
            return (
              <div key={g} className="mb-4">
                <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">{g}</div>
                {gi.map((i) => (
                  <NavLink
                    key={i.to}
                    to={i.to}
                    end={i.to === '/'}
                    className={({ isActive }) =>
                      cx(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition',
                        isActive ? 'bg-brand-soft text-brand-text' : 'text-muted hover:bg-raised hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute -left-3 top-2 h-[calc(100%-16px)] w-1 rounded-r-full bg-brand" />}
                        <i.icon className="h-[18px] w-[18px]" />
                        <span className="flex-1">{i.label}</span>
                        {i.key && <span className="text-[10px] font-semibold text-faint opacity-0 transition group-hover:opacity-100">Alt {i.key}</span>}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-line p-3">
          <div className="mb-2 flex items-center justify-between px-2 text-xs text-faint">
            <span className="flex items-center gap-1.5">
              {online ? <Wifi className="h-3.5 w-3.5 text-ok" /> : <WifiOff className="h-3.5 w-3.5 text-warn" />}
              {online ? 'Online' : 'Offline: saving locally'}
            </span>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-lg p-1.5 hover:bg-raised hover:text-ink" aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          <button onClick={startSwitch} disabled={!canSwitch} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition enabled:hover:bg-raised">
            <Avatar staff={staff} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{staff?.name ?? 'Sign in'}</div>
              <div className="text-xs text-faint">{staff ? ROLE_LABEL[staff.role] : 'Tap to choose'}</div>
            </div>
            {canSwitch && <ChevronsUpDown className="h-4 w-4 text-faint" />}
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print safe-t sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/80 px-4 py-2.5 backdrop-blur-xl lg:hidden">
          <Wordmark size={30} sub={false} />
          <div className="flex items-center gap-1">
            {!online && <WifiOff className="mr-1 h-4 w-4 text-warn" />}
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="grid h-11 w-11 place-items-center rounded-lg text-muted" aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <button onClick={startSwitch} disabled={!canSwitch} className="grid h-11 w-11 place-items-center" aria-label={canSwitch ? 'Switch user' : staff?.name ?? 'Signed in'}>
              <Avatar staff={staff} size={32} />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1480px] px-4 pb-28 pt-5 md:px-6 lg:px-8 lg:pb-10 lg:pt-7">{allowed ? children : null}</div>
        </main>
      </div>

      {/* Phone bottom bar */}
      <nav id="bottom-nav" className={cx('no-print safe-b fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden', role === 'none' && 'hidden')}>
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5">
          {[tabs[0], tabs[1], null, tabs[2]].map((t, i) =>
            t ? (
              <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cx('flex flex-col items-center gap-1 pb-2 pt-1 text-[11px] font-semibold', isActive ? 'text-brand-text' : 'text-faint')}>
                <t.icon className="h-[22px] w-[22px]" />
                {t.shortLabel}
              </NavLink>
            ) : (
              <div key={'scan' + i} className="flex justify-center">
                <button onClick={() => nav('/scan')} className="-mt-6 mb-1.5 grid h-16 w-16 place-items-center rounded-[22px] bg-brand text-brand-ink shadow-glow transition active:scale-95" aria-label="Scan">
                  <SCAN_ICON className="h-7 w-7" />
                </button>
              </div>
            ),
          )}
          <button onClick={() => setMore(true)} className={cx('flex flex-col items-center gap-1 pb-2 pt-1 text-[11px] font-semibold', more ? 'text-brand-text' : 'text-faint')}>
            <MoreHorizontal className="h-[22px] w-[22px]" />
            More
          </button>
        </div>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="Menu">
        <div className="grid grid-cols-3 gap-2.5">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => cx('flex flex-col items-center gap-2 rounded-2xl border p-3.5 text-center text-xs font-semibold transition', isActive ? 'border-brand/40 bg-brand-soft text-brand-text' : 'border-line bg-raised text-muted')}>
              <i.icon className="h-6 w-6" />
              {i.label}
            </NavLink>
          ))}
        </div>
        {canSwitch && (
          <Button className="mt-4" block icon={<LogOut className="h-4 w-4" />} onClick={() => { setMore(false); setSwitching(true); }}>
            Switch user
          </Button>
        )}
      </Modal>

      <StaffSwitcher open={locked || switching} locked={locked} onClose={() => setSwitching(false)} />
    </div>
  );
}

export function Splash() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex animate-in flex-col items-center gap-3">
        <Mark size={56} />
        <div className="text-sm text-muted">Getting the shop ready…</div>
      </div>
    </div>
  );
}
