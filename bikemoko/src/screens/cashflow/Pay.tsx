import { useMemo, useState } from 'react';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/hooks';
import { ACCOUNTS, balances } from '@/domain/cashflow';
import type { Account, AccountId, CashEntry, Centavos, Refund, Sale } from '@/domain/types';
import { money } from '@/domain/util';
import { Button, Field, Modal, MoneyInput, Select, Toggle, run } from '@/ui/kit';

const NONE: never[] = [];

/** What each account holds right now (opening balance, sales, and recorded money moves). */
export function useBalances(): Record<AccountId, Centavos> {
  const accounts = useLiveQuery(() => db.accounts.toArray(), [], NONE as Account[]);
  const sales = useLiveQuery(() => db.sales.toArray(), [], NONE as Sale[]);
  const entries = useLiveQuery(() => db.cashEntries.toArray(), [], NONE as CashEntry[]);
  const refunds = useLiveQuery(() => db.refunds.toArray(), [], NONE as Refund[]);
  return useMemo(() => balances(accounts, sales, entries, refunds), [accounts, sales, entries, refunds]);
}

export function AccountSelect({ value, onChange, label = 'Pay from' }: { value: AccountId; onChange: (a: AccountId) => void; label?: string }) {
  const bal = useBalances();
  return (
    <Field label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value as AccountId)}>
        {ACCOUNTS.map((a) => (
          <option key={a.id} value={a.id}>{a.name} ({money(bal[a.id] ?? 0)})</option>
        ))}
      </Select>
    </Field>
  );
}

/** Warns when an amount is more than the account holds. The person must switch the toggle on to go ahead. */
export function NegativeWarning({ balance, amount, ok, onOk, verb = 'Pay' }: { balance: Centavos; amount: Centavos; ok: boolean; onOk: (v: boolean) => void; verb?: string }) {
  if (amount <= balance) return null;
  return (
    <div className="space-y-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
      <p>
        This account only has {money(balance)}. {verb} {money(amount)} and it will go down to {money(balance - amount)}.
      </p>
      <Toggle checked={ok} onChange={onOk} label="Yes, I know. Go ahead anyway." />
    </div>
  );
}

export interface PayTarget {
  title: string;
  sub?: string;
  amount: Centavos;
  max?: Centavos;
  account: AccountId;
  done: string;
  go: (amount: Centavos, account: AccountId) => Promise<unknown>;
}

/** One small modal for every "Pay" button. The caller keys it so it resets for each target. */
export function PayModal({ target, onClose }: { target: PayTarget | null; onClose: () => void }) {
  if (!target) return null;
  return <PayForm key={target.title + target.amount} target={target} onClose={onClose} />;
}

function PayForm({ target, onClose }: { target: PayTarget; onClose: () => void }) {
  const [amount, setAmount] = useState(target.amount);
  const [account, setAccount] = useState<AccountId>(target.account);
  const [busy, setBusy] = useState(false);
  const bal = useBalances();
  const [override, setOverride] = useState(false);
  const short = amount > (bal[account] ?? 0);
  const bad = amount <= 0 || (target.max !== undefined && amount > target.max) || (short && !override);
  const pay = async () => {
    setBusy(true);
    const ok = await run(async () => (await target.go(amount, account), true), target.done);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={target.title}
      footer={
        <>
          <Button block onClick={onClose}>Cancel</Button>
          <Button variant="primary" block loading={busy} disabled={bad} onClick={pay}>Pay now</Button>
        </>
      }
    >
      <div className="space-y-4">
        {target.sub && <p className="text-sm text-muted">{target.sub}</p>}
        <Field label="Amount" error={target.max !== undefined && amount > target.max ? 'That is more than what is left' : undefined}>
          <MoneyInput value={amount} onChange={(v) => { setAmount(v); setOverride(false); }} autoFocus onEnter={() => !bad && !busy && pay()} />
        </Field>
        <AccountSelect value={account} onChange={(a) => { setAccount(a); setOverride(false); }} />
        <NegativeWarning balance={bal[account] ?? 0} amount={amount} ok={override} onOk={setOverride} />
      </div>
    </Modal>
  );
}
