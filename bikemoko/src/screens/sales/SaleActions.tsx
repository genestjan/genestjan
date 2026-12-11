// Void and refund dialogs, and the sale detail with its receipt. Used by Sales history and the POS receipt dialog.
import { useEffect, useMemo, useState } from 'react';
import { Ban, Printer, RotateCcw } from 'lucide-react';
import { Badge, Button, Field, Input, Modal, Money, Segmented, Select, Stepper, Textarea, Toggle, run } from '@/ui/kit';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/hooks';
import { useSession } from '@/app/session';
import { can } from '@/app/permissions';
import { devicePinsKnown, refundDeposit, refundSale, voidSale } from '@/data/salesActions';
import { ACCOUNTS, accountFor, saleInflowsOf } from '@/domain/cashflow';
import { canVoidNow, refundAmount, refundableQty } from '@/domain/refunds';
import { money } from '@/domain/util';
import type { AccountId, Customer, Refund, Sale, Settings, WorkOrder } from '@/domain/types';
import { Receipt, type ReceiptSize } from '../pos/Receipt';

const accountName = (a: AccountId) => ACCOUNTS.find((x) => x.id === a)?.name ?? a;

/** Owner PIN box for a cashier. Says plainly when this device cannot check it. */
export function OwnerPin({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const known = useLiveQuery(() => devicePinsKnown(), []);
  return (
    <Field
      label="Owner PIN"
      hint={known === false ? 'This device cannot check the PIN. The cloud checks it when this is sent. A wrong PIN shows up in Needs review.' : 'Ask the owner to type their PIN.'}
    >
      <Input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        aria-label="Owner PIN"
      />
    </Field>
  );
}

/** What the sale took in, by account, as one line of text. */
const moneyBack = (s: Sale) =>
  saleInflowsOf(s)
    .map((f) => `${accountName(f.accountId)} ${money(f.amount)}`)
    .join(', ');

export function VoidModal({ sale, open, onClose, onDone }: { sale: Sale; open: boolean; onClose: () => void; onDone?: (s: Sale) => void }) {
  const { role, staff, shift } = useSession();
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [job, setJob] = useState<'ready' | 'cancelled'>('ready');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) (setReason(''), setPin(''), setJob('ready'));
  }, [open]);
  const allowed = canVoidNow(sale, { role, openShiftId: shift?.id ?? null });
  const items = sale.lines.filter((l) => l.kind === 'part').reduce((t, l) => t + l.qty, 0);
  const back = moneyBack(sale);
  const cashier = role === 'cashier';
  const ready = allowed && reason.trim().length > 0 && (!cashier || pin.length >= 4);

  const go = async () => {
    setBusy(true);
    const done = await run(() => voidSale(sale.id, { reason, role: role === 'none' ? 'mechanic' : role, staffId: staff?.id ?? null, shiftId: shift?.id ?? null, ownerPin: pin, jobStatus: job }), `${sale.receiptNo} voided`);
    setBusy(false);
    if (done) {
      onDone?.(done);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Void ${sale.receiptNo}?`}
      footer={
        <>
          <Button block size="lg" onClick={onClose}>
            Keep the sale
          </Button>
          <Button block size="lg" variant="danger" disabled={!ready} loading={busy} onClick={go}>
            Void sale
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">Use this for a mistake made today. The whole sale is undone:</p>
        <ul className="space-y-1.5 rounded-2xl bg-raised p-4 text-sm">
          {items > 0 && (
            <li>
              {items} item{items === 1 ? '' : 's'} go back on the shelf.
            </li>
          )}
          {back ? <li>Money goes back to the customer: {back}.</li> : <li>No money was taken today, so none goes back.</li>}
          {sale.workOrderId && <li>The deposit stays with the job.</li>}
          {sale.labor && <li>The mechanic share for this bill no longer counts.</li>}
        </ul>
        {sale.workOrderId && (
          <Field label="What happens to the job">
            <Segmented
              value={job}
              onChange={setJob}
              options={[
                { value: 'ready', label: 'Back to Ready' },
                { value: 'cancelled', label: 'Cancel the job' },
              ]}
            />
          </Field>
        )}
        {!allowed && <p className="rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm text-bad">A cashier can only void a sale from the shift that is open now. Ask the owner.</p>}
        <Field label="Reason (required)">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: rang up the wrong item" aria-label="Reason for the void" />
        </Field>
        {cashier && <OwnerPin value={pin} onChange={setPin} />}
      </div>
    </Modal>
  );
}

export function RefundModal({ sale, refunds, open, onClose, onDone }: { sale: Sale; refunds: Refund[]; open: boolean; onClose: () => void; onDone?: (r: Refund) => void }) {
  const { role, staff, shift } = useSession();
  const left = useMemo(() => refundableQty(sale, refunds), [sale, refunds]);
  const firstAccount = useMemo<AccountId>(() => {
    const p = sale.payments.find((x) => !x.isDeposit && x.amount > 0) ?? sale.payments[0];
    return p ? accountFor(p.method) : 'cash';
  }, [sale]);
  const [qty, setQty] = useState<number[]>([]);
  const [account, setAccount] = useState<AccountId>(firstAccount);
  const [restock, setRestock] = useState(true);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setQty(sale.lines.map(() => 0));
    setAccount(firstAccount);
    setRestock(true);
    setReason('');
  }, [open, sale, firstAccount]);
  const picks = qty.map((q, lineIndex) => ({ lineIndex, qty: q })).filter((p) => p.qty > 0);
  const amount = picks.length ? refundAmount(sale, refunds, picks) : 0;
  const hasGoods = picks.some((p) => sale.lines[p.lineIndex].kind === 'part');
  const hasLabour = picks.some((p) => sale.lines[p.lineIndex].kind === 'labor');
  const ready = picks.length > 0 && reason.trim().length > 0;

  const go = async () => {
    setBusy(true);
    const done = await run(
      () => refundSale(sale.id, { lines: picks, accountId: account, reason, restock: hasGoods && restock, role: role === 'none' ? 'mechanic' : role, staffId: staff?.id ?? null, shiftId: shift?.id ?? null }),
      'Refund saved',
    );
    setBusy(false);
    if (done) {
      onDone?.(done);
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Refund from ${sale.receiptNo}`}
      footer={
        <>
          <Button block size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button block size="lg" variant="danger" disabled={!ready} loading={busy} onClick={go}>
            Refund {money(amount)}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted">Pick what the customer is handing back.</p>
          <Button size="md" variant="ghost" onClick={() => setQty(left)} disabled={left.every((n) => n === 0)}>
            Refund all
          </Button>
        </div>
        <div className="divide-y divide-line/70 rounded-2xl border border-line">
          {sale.lines.map((l, i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{l.name}</div>
                <div className="text-xs text-muted">
                  {money(l.unitPrice)} each{l.serial ? ` · S/N ${l.serial}` : ''} · {left[i] === 0 ? 'all refunded' : `${left[i]} can be refunded`}
                </div>
              </div>
              {left[i] > 0 ? <Stepper value={qty[i] ?? 0} onChange={(n) => setQty((q) => q.map((x, j) => (j === i ? n : x)))} min={0} max={left[i]} /> : <Badge>Done</Badge>}
            </div>
          ))}
        </div>
        {sale.discount > 0 && <p className="text-xs text-faint">The sale had a discount, so each item is refunded at its share of what was paid.</p>}
        <Field label="Money comes out of">
          <Select value={account} onChange={(e) => setAccount(e.target.value as AccountId)} aria-label="Money comes out of">
            {ACCOUNTS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        {hasGoods && (
          <div className="flex min-h-11 items-center">
            <Toggle checked={restock} onChange={setRestock} label="Put the items back on the Store shelf" />
          </div>
        )}
        {hasGoods && !restock && <p className="text-xs text-faint">Leave this off for damaged goods. They stay off the shelf and stay a cost.</p>}
        {hasLabour && sale.labor && <p className="text-xs text-faint">Refunded labour comes off the mechanic share for this bill.</p>}
        <Field label="Reason (required)">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: wrong size, customer returned it" aria-label="Reason for the refund" />
        </Field>
      </div>
    </Modal>
  );
}

/** One sale: receipt preview with VOIDED and refunds, print, void and refund. */
export function SaleDetail({ sale, open, onClose, settings, customer, staffName }: { sale: Sale; open: boolean; onClose: () => void; settings?: Settings; customer?: Customer | null; staffName?: string }) {
  const { role, shift } = useSession();
  const live = useLiveQuery(() => db.sales.get(sale.id), [sale.id]) ?? sale;
  const refunds = useLiveQuery(() => db.refunds.where('saleId').equals(sale.id).sortBy('createdAt'), [sale.id]) ?? [];
  const [size, setSize] = useState<ReceiptSize>(live.workOrderId ? 'a4' : '80');
  const [voiding, setVoiding] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const left = refundableQty(live, refunds).reduce((a, b) => a + b, 0);
  const canVoid = can(role, 'sale.void') && !live.voided && refunds.length === 0;
  const voidNow = canVoid && canVoidNow(live, { role, openShiftId: shift?.id ?? null });
  const canRefund = can(role, 'sale.refund') && !live.voided && left > 0;
  return (
    <>
      <Modal
        open={open && !voiding && !refunding}
        wide
        onClose={onClose}
        title={
          <span className="flex flex-wrap items-center gap-2">
            Receipt {live.receiptNo}
            {live.voided && <Badge tone="bad">Voided</Badge>}
            {!live.voided && refunds.length > 0 && <Badge tone="warn">{left > 0 ? 'Part refunded' : 'Refunded'}</Badge>}
          </span>
        }
        footer={
          <div className="flex w-full flex-wrap gap-2">
            <Button size="lg" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
              Print
            </Button>
            {canVoid && (
              <Button size="lg" variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => setVoiding(true)} disabled={!voidNow} title={voidNow ? undefined : 'Only the owner can void a sale from an earlier shift'}>
                Void
              </Button>
            )}
            {canRefund && (
              <Button size="lg" variant="danger" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setRefunding(true)}>
                Refund
              </Button>
            )}
            <Button size="lg" variant="primary" className="ml-auto" onClick={onClose}>
              Done
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Money value={live.total - refunds.reduce((t, r) => t + r.amount, 0)} className="font-display text-3xl font-bold" />
            {live.voided && <div className="text-sm text-bad">Voided{live.voidReason ? `: ${live.voidReason}` : ''}</div>}
            {canVoid && !voidNow && <div className="text-sm text-muted">Only the owner can void a sale from an earlier shift. You can still refund it.</div>}
          </div>
          <Segmented
            value={size}
            onChange={setSize}
            options={[
              { value: '58', label: '58mm' },
              { value: '80', label: '80mm' },
              { value: 'a4', label: 'A4' },
            ]}
          />
        </div>
        <div className="max-h-[50vh] overflow-auto rounded-2xl border border-line bg-raised p-3">
          <Receipt sale={live} refunds={refunds} settings={settings} customer={customer} staffName={staffName} size={size} />
        </div>
        {open && <Receipt portal sale={live} refunds={refunds} settings={settings} customer={customer} staffName={staffName} size={size} />}
      </Modal>
      <VoidModal sale={live} open={voiding} onClose={() => setVoiding(false)} />
      <RefundModal sale={live} refunds={refunds} open={refunding} onClose={() => setRefunding(false)} />
    </>
  );
}

/** A cancelled job that was never billed: hand the whole deposit back. */
export function DepositRefundModal({ job, open, onClose }: { job: WorkOrder; open: boolean; onClose: () => void }) {
  const { role, staff, shift } = useSession();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const ok = await run(() => refundDeposit(job.id, { role: role === 'none' ? 'mechanic' : role, staffId: staff?.id ?? null, shiftId: shift?.id ?? null }), 'Deposit handed back');
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Hand back the deposit for ${job.jobNo}?`}
      footer={
        <>
          <Button block size="lg" onClick={onClose}>
            Not now
          </Button>
          <Button block size="lg" variant="danger" loading={busy} onClick={go}>
            Hand back {money(job.deposit)}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">The job was cancelled before it was billed. The whole deposit goes back to the customer, from the account it was paid into.</p>
    </Modal>
  );
}
