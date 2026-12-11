import { useState } from 'react';
import { Badge, Button, Field, Modal, Money, MoneyInput, Stat, run } from '@/ui/kit';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/hooks';
import { closeShift, openShift } from '@/data/actions';
import { PAY_METHODS } from '@/domain/payments';
import type { Shift, Staff } from '@/domain/types';
import { overShort, reading } from './helpers';

export function ShiftPanel({ open, onClose, shift, staff }: { open: boolean; onClose: () => void; shift: Shift | null; staff: Staff | null }) {
  const [cash, setCash] = useState(0);
  const [counted, setCounted] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [done, setDone] = useState<{ counted: number; expected: number } | null>(null);
  // This shift's sales, plus any sale voided while it was open (the void's cash left this drawer).
  const sales =
    useLiveQuery(async () => {
      if (!shift) return [];
      const own = await db.sales.where('shiftId').equals(shift.id).toArray();
      const voided = await db.sales.filter((x) => x.voided && !!x.voidedAt && x.voidedAt >= shift.openedAt && x.shiftId !== shift.id).toArray();
      return [...own, ...voided];
    }, [shift?.id]) ?? [];
  const entries = useLiveQuery(() => db.cashEntries.where('accountId').equals('cash').toArray(), [], []) ?? [];
  const refunds = useLiveQuery(() => (shift ? db.refunds.where('createdAt').aboveOrEqual(shift.openedAt).toArray() : []), [shift?.id]) ?? [];
  const r = shift ? reading(shift, sales, entries, refunds) : null;

  const close = () => {
    setDone(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title={shift ? 'Shift and X-reading' : done ? 'Shift closed (Z-reading)' : 'Open a shift'}>
      {done ? (
        <div className="space-y-3">
          <Stat label="Expected cash" value={<Money value={done.expected} />} />
          <Stat label="Counted cash" value={<Money value={done.counted} />} />
          <OverShort diff={overShort(done.counted, done.expected)} />
          <Button block variant="primary" onClick={close}>
            Done
          </Button>
        </div>
      ) : !shift || !r ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">Count the cash in the drawer and enter it to start the day.</p>
          <Field label="Opening cash">
            <MoneyInput value={cash} onChange={setCash} autoFocus />
          </Field>
          <Button
            block
            size="lg"
            variant="primary"
            loading={busy}
            disabled={!staff}
            onClick={async () => {
              if (!staff) return;
              setBusy(true);
              await run(() => openShift(staff.id, cash), 'Shift opened');
              setBusy(false);
              setCash(0);
            }}
          >
            Open shift
          </Button>
          {!staff && <p className="text-xs text-faint">Choose who is using this device first.</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Sales" value={r.sales} hint={`Since ${new Date(shift.openedAt).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })}`} />
            <Stat label="Total sold" value={<Money value={r.total} />} />
          </div>
          <div className="rounded-2xl border border-line">
            {PAY_METHODS.map((m) => (
              <div key={m.id} className="flex justify-between border-b border-line/70 px-4 py-2.5 text-sm last:border-0">
                <span className="text-muted">{m.label}</span>
                <Money value={r.byMethod[m.id]} strong />
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-raised p-4 text-sm">
            <Line k="Opening cash" v={shift.openingCash} />
            <Line k="Cash sales" v={r.cashSales} />
            <Line k="Change given" v={-r.change} />
            {r.drawerIn > 0 && <Line k="Other cash in (deposits, top-ups)" v={r.drawerIn} />}
            {r.drawerOut > 0 && <Line k="Other cash out (bills, banking)" v={-r.drawerOut} />}
            {r.voids > 0 && <Line k={`Voided sales (${r.voids}), cash given back`} v={-r.voidCash} />}
            {r.refunds > 0 && <Line k={`Refunds (${r.refunds}), cash given back`} v={-r.refundCash} />}
            <div className="mt-2 flex justify-between border-t border-line pt-2 text-base font-bold">
              <span>Expected cash</span>
              <Money value={r.expectedCash} />
            </div>
          </div>
          <div className="border-t border-line pt-4">
            <h4 className="mb-2 font-semibold">Close shift (Z-reading)</h4>
            <Field label="Counted cash in drawer">
              <MoneyInput value={counted} onChange={setCounted} />
            </Field>
            <div className="mt-3">
              <OverShort diff={overShort(counted, r.expectedCash)} />
            </div>
            {sure ? (
              <div className="mt-3 rounded-2xl border border-bad/30 bg-bad/5 p-3">
                <p className="text-sm">
                  Close the shift with <Money value={counted} strong /> counted? You cannot reopen it.
                </p>
                <div className="mt-3 flex gap-2">
                  <Button block onClick={() => setSure(false)}>
                    Keep it open
                  </Button>
                  <Button
                    block
                    variant="danger"
                    loading={busy}
                    onClick={async () => {
                      setBusy(true);
                      const ok = await run(async () => {
                        await closeShift(shift.id, counted);
                        return true;
                      }, 'Shift closed');
                      setBusy(false);
                      setSure(false);
                      if (ok) {
                        setDone({ counted, expected: r.expectedCash });
                        setCounted(0);
                      }
                    }}
                  >
                    Yes, close shift
                  </Button>
                </div>
              </div>
            ) : (
              <Button block size="lg" variant="danger" className="mt-3" onClick={() => setSure(true)}>
                Close shift
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Line({ k, v }: { k: string; v: number }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-muted">{k}</span>
      <Money value={v} />
    </div>
  );
}

function OverShort({ diff }: { diff: number }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
      <span className="text-sm text-muted">{diff === 0 ? 'Drawer balances' : diff > 0 ? 'Over' : 'Short'}</span>
      <span className="flex items-center gap-2">
        <Money value={Math.abs(diff)} className="text-xl font-bold" />
        <Badge tone={diff === 0 ? 'ok' : diff > 0 ? 'info' : 'bad'}>{diff === 0 ? 'OK' : diff > 0 ? 'Over' : 'Short'}</Badge>
      </span>
    </div>
  );
}
