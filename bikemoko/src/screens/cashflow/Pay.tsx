import { useState } from 'react';
import { ACCOUNTS } from '@/domain/cashflow';
import type { AccountId, Centavos } from '@/domain/types';
import { Button, Field, Modal, MoneyInput, Select, run } from '@/ui/kit';

export function AccountSelect({ value, onChange, label = 'Pay from' }: { value: AccountId; onChange: (a: AccountId) => void; label?: string }) {
  return (
    <Field label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value as AccountId)}>
        {ACCOUNTS.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
      </Select>
    </Field>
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
  const bad = amount <= 0 || (target.max !== undefined && amount > target.max);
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
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <AccountSelect value={account} onChange={setAccount} />
      </div>
    </Modal>
  );
}
