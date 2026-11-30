import { useState } from 'react';
import { dayKey } from '@/domain/dates';
import { Wallet } from 'lucide-react';
import { saveAccount } from '@/data/actions';
import { ACCOUNTS } from '@/domain/cashflow';
import type { Account, AccountId } from '@/domain/types';
import { Button, Card, Field, Input, Modal, MoneyInput, run } from '@/ui/kit';

function SetupForm({ accounts, onDone }: { accounts: Account[]; onDone?: () => void }) {
  const [vals, setVals] = useState<Record<AccountId, number>>(() => {
    const v = { cash: 0, gcash: 0, maya: 0, bank: 0 } as Record<AccountId, number>;
    for (const a of accounts) v[a.id] = a.openingBalance;
    return v;
  });
  const [date, setDate] = useState(() => dayKey(accounts[0]?.openingDate ?? Date.now()));
  const save = async () => {
    const iso = new Date(`${date || dayKey(Date.now())}T00:00:00+08:00`).toISOString();
    const ok = await run(async () => {
      for (const a of ACCOUNTS) await saveAccount(a.id, vals[a.id], iso);
      return true;
    }, 'Balances saved');
    if (ok) onDone?.();
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {ACCOUNTS.map((a) => (
          <Field key={a.id} label={a.name}>
            <MoneyInput value={vals[a.id]} onChange={(c) => setVals((v) => ({ ...v, [a.id]: c }))} />
          </Field>
        ))}
      </div>
      <Field label="As of which day?" hint="Sales and payments before this day are not counted again.">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Button variant="primary" size="lg" block onClick={save}>Save my balances</Button>
    </div>
  );
}

export function SetupCard({ accounts }: { accounts: Account[] }) {
  return (
    <Card className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand-text"><Wallet className="h-5 w-5" /></div>
        <div>
          <h2 className="text-lg font-bold">Tell me how much money you have today</h2>
          <p className="text-sm text-muted">Count each place once. You can change this later.</p>
        </div>
      </div>
      <SetupForm accounts={accounts} />
    </Card>
  );
}

export function SetupModal({ open, onClose, accounts }: { open: boolean; onClose: () => void; accounts: Account[] }) {
  return (
    <Modal open={open} onClose={onClose} title="Opening balances">
      <SetupForm accounts={accounts} onDone={onClose} />
    </Modal>
  );
}
