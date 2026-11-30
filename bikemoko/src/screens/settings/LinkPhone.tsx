// Owner: make a one-time code that links a staff member's phone (or a counter PC login) to that person.
import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Button, Modal } from '@/ui/kit';
import { createJoinCode } from '@/data/sync';
import type { Staff } from '@/domain/types';

/** "29:59" style countdown, or null once the time is up. */
export function countdown(expiresAt: string, now: number): string | null {
  const left = Math.floor((new Date(expiresAt).getTime() - now) / 1000);
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

export function LinkPhoneButton({ staff }: { staff: Staff }) {
  const [open, setOpen] = useState(false);
  if (staff.role === 'owner' || !staff.active) return <span className="text-muted">-</span>;
  return (
    <>
      <Button size="sm" icon={<Smartphone className="h-4 w-4" />} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>Link a phone</Button>
      {open && <LinkPhoneModal staff={staff} onClose={() => setOpen(false)} />}
    </>
  );
}

function LinkPhoneModal({ staff, onClose }: { staff: Staff; onClose: () => void }) {
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const make = async () => {
    setBusy(true);
    setError(null);
    const r = await createJoinCode(staff.id);
    setBusy(false);
    if ('error' in r) return setError(r.error);
    setCode(r);
  };
  useEffect(() => {
    void make();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const left = code ? countdown(code.expiresAt, now) : null;
  return (
    <Modal open onClose={onClose} title={`Link a phone for ${staff.name}`} footer={<Button className="flex-1" onClick={onClose}>Done</Button>}>
      <div onClick={(e) => e.stopPropagation()} className="space-y-4 text-center">
        <p className="text-sm text-muted">
          On {staff.name.split(' ')[0]}'s phone: open Bikemoko, choose Join the shop, sign in with their own email, then type this code. It works once.
        </p>
        {code && left ? (
          <>
            <div className="num select-all font-display text-5xl font-bold tracking-[0.3em]" aria-label="Join code">{code.code}</div>
            <p className="num text-sm text-muted">Works for another {left}</p>
          </>
        ) : (
          <div className="space-y-3">
            {code && !left && <p className="text-sm font-medium text-warn">This code has run out.</p>}
            {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
            <Button variant="primary" loading={busy} onClick={() => void make()}>Make a new code</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
