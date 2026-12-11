import { useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Receipt } from 'lucide-react';
import { payBill, payExpense, payMechanic, recordCash, saveExpense, transferCash } from '@/data/actions';
import { useStaff } from '@/data/hooks';
import { useSession } from '@/app/session';
import { ACCOUNTS } from '@/domain/cashflow';
import { mechanicBalances } from '@/domain/labor';
import { uid } from '@/domain/util';
import { EXPENSE_LABEL, type AccountId, type Bill, type CashEntry, type ExpenseCategory, type PlannedExpense, type Refund, type Sale } from '@/domain/types';
import { Badge, Button, Card, Drawer, Empty, Field, Input, Modal, Money, MoneyInput, Section, Segmented, Select, Table, Toggle, run, type Tone } from '@/ui/kit';
import { AccountSelect, NegativeWarning, useBalances, type PayTarget } from './Pay';
import { dayKey, manilaNoon } from '@/domain/dates';
import { PLAN_CATEGORIES, PRESETS, filterBills, fmtDay } from './helpers';

const today = () => dayKey(Date.now());

// ---------- Supplier bills ----------

const BILL_LABEL: Record<Bill['status'], string> = { open: 'Unpaid', partial: 'Part paid', paid: 'Paid' };
const BILL_TONE: Record<Bill['status'], Tone> = { open: 'warn', partial: 'info', paid: 'ok' };

export function BillsTab({ bills, supplierName, pay }: { bills: Bill[]; supplierName: (id: string) => string; pay: (t: PayTarget) => void }) {
  const [f, setF] = useState<'open' | 'partial' | 'paid' | 'all'>('open');
  const { staff } = useSession();
  const rows = useMemo(() => filterBills(bills, f), [bills, f]);
  return (
    <div className="space-y-3">
      <Segmented value={f} onChange={setF} options={[{ value: 'open', label: 'Open' }, { value: 'partial', label: 'Part paid' }, { value: 'paid', label: 'Paid' }, { value: 'all', label: 'All' }]} />
      <Table
        rows={rows}
        rowKey={(b) => b.id}
        empty={<Empty icon={<Receipt className="h-6 w-6" />} title="No bills here" sub="A bill appears when you order from or receive goods from a supplier." />}
        cols={[
          { key: 's', label: 'Supplier', cell: (b) => <span className="font-semibold">{supplierName(b.supplierId)}</span> },
          { key: 'n', label: 'PO', cell: (b) => <span className="num text-muted">{b.notes || 'None'}</span> },
          { key: 'a', label: 'Amount', align: 'right', cell: (b) => <Money value={b.amount} /> },
          { key: 'p', label: 'Paid', align: 'right', cell: (b) => <Money value={b.paid} /> },
          { key: 'b', label: 'Balance', align: 'right', cell: (b) => <Money value={b.amount - b.paid} strong /> },
          { key: 'd', label: 'Due', cell: (b) => <span className={b.status !== 'paid' && dayKey(b.dueDate) < today() ? 'num font-semibold text-bad' : 'num'}>{fmtDay(b.dueDate, true)}</span> },
          { key: 'st', label: 'Status', cell: (b) => <Badge tone={BILL_TONE[b.status]} dot>{BILL_LABEL[b.status]}</Badge> },
          {
            key: 'go',
            label: '',
            cell: (b) =>
              b.status === 'paid' ? null : (
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() =>
                    pay({ title: `Pay ${supplierName(b.supplierId)}`, sub: b.notes, amount: b.amount - b.paid, max: b.amount - b.paid, account: 'cash', done: 'Bill paid', go: (amt, acc) => payBill(b.id, amt, acc, staff?.id) })
                  }
                >
                  Pay
                </Button>
              ),
          },
        ]}
      />
    </div>
  );
}

// ---------- Planned expenses ----------

interface Draft {
  id?: string;
  name: string;
  category: ExpenseCategory;
  amount: number;
  frequency: PlannedExpense['frequency'];
  nextDue: string; // yyyy-mm-dd
  accountId: AccountId;
  active: boolean;
}
const BLANK = (): Draft => ({ name: '', category: 'utilities', amount: 0, frequency: 'monthly', nextDue: today(), accountId: 'cash', active: true });
const FREQ: Record<PlannedExpense['frequency'], string> = { once: 'Once', weekly: 'Every week', monthly: 'Every month' };

export function ExpensesTab({ expenses, pay }: { expenses: PlannedExpense[]; pay: (t: PayTarget) => void }) {
  const { staff } = useSession();
  const [draft, setDraft] = useState<Draft | null>(null);
  const rows = useMemo(() => [...expenses].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDue.localeCompare(b.nextDue)), [expenses]);
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setDraft(BLANK())}>Add expense</Button>
      </div>
      <Table
        rows={rows}
        rowKey={(e) => e.id}
        empty={<Empty icon={<Receipt className="h-6 w-6" />} title="No planned expenses" sub="Add electricity, rent, payroll, tax and more so the forecast knows about them." action={<Button variant="primary" onClick={() => setDraft(BLANK())}>Add expense</Button>} />}
        cols={[
          { key: 'n', label: 'What', cell: (e) => <span className={e.active ? 'font-semibold' : 'text-faint'}>{e.name}{!e.active && <Badge className="ml-2">Off</Badge>}</span> },
          { key: 'c', label: 'Type', cell: (e) => EXPENSE_LABEL[e.category] },
          { key: 'f', label: 'How often', cell: (e) => FREQ[e.frequency] },
          { key: 'a', label: 'Amount', align: 'right', cell: (e) => <Money value={e.amount} /> },
          { key: 'd', label: 'Next due', cell: (e) => <span className={e.active && dayKey(e.nextDue) < today() ? 'num font-semibold text-bad' : 'num'}>{fmtDay(e.nextDue, true)}</span> },
          {
            key: 'go',
            label: '',
            cell: (e) => (
              <div className="flex justify-end gap-1">
                {e.active && (
                  <Button size="sm" variant="soft" onClick={() => pay({ title: `Pay ${e.name}`, sub: 'Bills change, so check the amount.', amount: e.amount, account: e.accountId, done: 'Expense paid', go: (amt, acc) => payExpense(e.id, amt, acc, staff?.id) })}>
                    Pay
                  </Button>
                )}
                <Button size="sm" variant="ghost" aria-label={`Edit ${e.name}`} onClick={() => setDraft({ id: e.id, name: e.name, category: e.category, amount: e.amount, frequency: e.frequency, nextDue: dayKey(e.nextDue), accountId: e.accountId, active: e.active })}>
                  <Pencil className="h-4 w-4" />
                </Button>
              </div>
            ),
          },
        ]}
      />
      {draft && <ExpenseDrawer key={draft.id ?? 'new'} initial={draft} onClose={() => setDraft(null)} />}
    </div>
  );
}

function ExpenseDrawer({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const [f, setF] = useState<Draft>(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!f.name.trim()) return setErr('Please give it a name');
    if (f.amount <= 0) return setErr('Please enter an amount');
    if (!f.nextDue) return setErr('Please pick a date');
    setErr('');
    const ok = await run(
      async () => (await saveExpense({ id: f.id ?? uid(), name: f.name.trim(), category: f.category, amount: f.amount, frequency: f.frequency, nextDue: manilaNoon(f.nextDue), accountId: f.accountId, active: f.active }), true),
      'Expense saved',
    );
    if (ok) onClose();
  };
  return (
    <Drawer open onClose={onClose} title={f.id ? 'Edit expense' : 'Add expense'} footer={<Button variant="primary" block onClick={save}>Save expense</Button>}>
      <div className="space-y-4">
        {!f.id && (
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-muted">Quick start</div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <Button key={p.label} size="sm" variant={f.name === p.label ? 'soft' : 'secondary'} onClick={() => setF((x) => ({ ...x, name: p.label, category: p.category, frequency: p.frequency }))}>
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        <Field label="Name" error={err}>
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Electricity" />
        </Field>
        <Field label="Type">
          <Select value={f.category} onChange={(e) => set('category', e.target.value as ExpenseCategory)}>
            {PLAN_CATEGORIES.map((c) => (
              <option key={c} value={c}>{EXPENSE_LABEL[c]}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount">
            <MoneyInput value={f.amount} onChange={(c) => set('amount', c)} />
          </Field>
          <Field label="How often">
            <Select value={f.frequency} onChange={(e) => set('frequency', e.target.value as Draft['frequency'])}>
              {(Object.keys(FREQ) as Draft['frequency'][]).map((k) => (
                <option key={k} value={k}>{FREQ[k]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Next due date">
            <Input type="date" value={f.nextDue} onChange={(e) => set('nextDue', e.target.value)} />
          </Field>
          <AccountSelect label="Usually paid from" value={f.accountId} onChange={(a) => set('accountId', a)} />
        </div>
        {f.id && <Toggle checked={f.active} onChange={(v) => set('active', v)} label="Active (counted in the forecast)" />}
      </div>
    </Drawer>
  );
}

// ---------- Mechanic shares ----------

export function MechanicsTab({ sales, entries, refunds = [], pay }: { sales: Sale[]; entries: CashEntry[]; refunds?: Refund[]; pay: (t: PayTarget) => void }) {
  const staff = useStaff();
  const me = useSession().staff;
  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.name])), [staff]);
  const bal = useMemo(() => mechanicBalances(sales, entries.filter((e) => e.refType === 'payout'), refunds), [sales, entries, refunds]);
  const people = [...bal.entries()].sort((a, b) => b[1].due - a[1].due);
  const jobs = useMemo(() => sales.filter((s) => !s.voided && s.labor).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15), [sales]);
  return (
    <div className="space-y-5">
      {people.length === 0 ? (
        <Empty icon={<Receipt className="h-6 w-6" />} title="No mechanic shares yet" sub="When a repair is billed, the mechanic's share shows up here." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {people.map(([id, b]) => (
            <Card key={id}>
              <div className="flex items-center justify-between gap-3">
                <div className="font-semibold">{names.get(id) ?? 'Mechanic'}</div>
                <Button size="sm" variant="soft" disabled={b.due <= 0} onClick={() => pay({ title: `Pay ${names.get(id) ?? 'mechanic'}`, sub: 'Labour share', amount: b.due, max: b.due, account: 'cash', done: 'Share paid', go: (amt, acc) => payMechanic(id, amt, acc, 'Labour share', me?.id) })}>
                  Pay
                </Button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div><div className="text-xs text-faint">Earned</div><Money value={b.earned} strong /></div>
                <div><div className="text-xs text-faint">Paid</div><Money value={b.paid} strong /></div>
                <div><div className="text-xs text-faint">Due</div><Money value={b.due} strong className={b.due > 0 ? 'text-warn' : undefined} /></div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Section title="Recent billed jobs">
        <Table
          rows={jobs}
          rowKey={(s) => s.id}
          empty={<Empty title="No billed jobs with labour yet" />}
          cols={[
            { key: 'd', label: 'Date', cell: (s) => <span className="num">{fmtDay(s.createdAt)}</span> },
            { key: 'm', label: 'Mechanic', cell: (s) => names.get(s.labor!.mechanicId) ?? 'Mechanic' },
            { key: 'l', label: 'Labour', align: 'right', cell: (s) => <Money value={s.labor!.net} /> },
            { key: 'p', label: 'Split', align: 'right', cell: (s) => `${s.labor!.pct}%` },
            { key: 'mm', label: 'Mechanic', align: 'right', cell: (s) => <Money value={s.labor!.mechanic} /> },
            { key: 's', label: 'Shop', align: 'right', cell: (s) => <Money value={s.labor!.shop} /> },
          ]}
        />
      </Section>
    </div>
  );
}

// ---------- History ----------

const CAT_LABEL: Record<string, string> = { ...EXPENSE_LABEL, deposit: 'Deposit', other_income: 'Other income', adjustment: 'Adjustment' };
const manualCats: (ExpenseCategory | 'other_income' | 'adjustment')[] = ['other_income', 'adjustment', 'utilities', 'rent', 'payroll', 'tax', 'incentives', 'marketing', 'other'];

export function HistoryTab({ entries }: { entries: CashEntry[] }) {
  const [acc, setAcc] = useState<'all' | AccountId>('all');
  const [cat, setCat] = useState('all');
  const [rec, setRec] = useState(false);
  const [move, setMove] = useState(false);
  const rows = useMemo(
    () => entries.filter((e) => (acc === 'all' || e.accountId === acc) && (cat === 'all' || e.category === cat)).sort((a, b) => b.date.localeCompare(a.date)),
    [entries, acc, cat],
  );
  const accName = (id: AccountId) => ACCOUNTS.find((a) => a.id === id)?.name ?? id;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Account" className="!w-auto" value={acc} onChange={(e) => setAcc(e.target.value as 'all' | AccountId)}>
          <option value="all">All accounts</option>
          {ACCOUNTS.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </Select>
        <Select aria-label="Category" className="!w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All types</option>
          {Object.entries(CAT_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
        <div className="ml-auto flex gap-2">
          <Button icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => setMove(true)}>Move money</Button>
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setRec(true)}>Record money in/out</Button>
        </div>
      </div>
      <Table
        rows={rows}
        rowKey={(e) => e.id}
        empty={<Empty icon={<Receipt className="h-6 w-6" />} title="No money moves yet" sub="Payments, deposits and transfers will be listed here. Sales are counted automatically." />}
        cols={[
          { key: 'd', label: 'Date', cell: (e) => <span className="num">{fmtDay(e.date, true)}</span> },
          { key: 'a', label: 'Account', cell: (e) => accName(e.accountId) },
          { key: 'c', label: 'Type', cell: (e) => CAT_LABEL[e.category] ?? e.category },
          { key: 'n', label: 'Note', cell: (e) => <span className="text-muted">{e.note || 'None'}</span> },
          { key: 'm', label: 'Amount', align: 'right', cell: (e) => <span className={e.direction === 'in' ? 'font-semibold text-ok' : 'font-semibold'}>{e.direction === 'in' ? '+' : '-'}<Money value={e.amount} /></span> },
        ]}
      />
      <RecordModal open={rec} onClose={() => setRec(false)} />
      <MoveModal open={move} onClose={() => setMove(false)} />
    </div>
  );
}

function RecordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { staff } = useSession();
  const [dir, setDir] = useState<'in' | 'out'>('out');
  const [acc, setAcc] = useState<AccountId>('cash');
  const [cat, setCat] = useState<(typeof manualCats)[number]>('other');
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const bal = useBalances();
  const [override, setOverride] = useState(false);
  const over = dir === 'out' && amount > (bal[acc] ?? 0);
  const go = async () => {
    const ok = await run(async () => (await recordCash(dir, acc, amount, cat, note, staff?.id), true), 'Saved');
    if (ok) {
      setAmount(0);
      setNote('');
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Record money in or out" footer={<><Button block onClick={onClose}>Cancel</Button><Button variant="primary" block disabled={amount <= 0 || (over && !override)} onClick={go}>Save</Button></>}>
      <div className="space-y-4">
        <Segmented value={dir} onChange={(v) => { setDir(v); setCat(v === 'in' ? 'other_income' : 'other'); }} options={[{ value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]} />
        <Field label="Amount"><MoneyInput value={amount} onChange={(v) => { setAmount(v); setOverride(false); }} autoFocus /></Field>
        <AccountSelect label="Account" value={acc} onChange={(a) => { setAcc(a); setOverride(false); }} />
        {dir === 'out' && <NegativeWarning balance={bal[acc] ?? 0} amount={amount} ok={override} onOk={setOverride} verb="Taking out" />}
        <Field label="Type">
          <Select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}>
            {manualCats.map((c) => (
              <option key={c} value={c}>{CAT_LABEL[c]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it for?" /></Field>
      </div>
    </Modal>
  );
}

function MoveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { staff } = useSession();
  const [from, setFrom] = useState<AccountId>('cash');
  const [to, setTo] = useState<AccountId>('bank');
  const [amount, setAmount] = useState(0);
  const bal = useBalances();
  const [override, setOverride] = useState(false);
  const over = amount > (bal[from] ?? 0);
  const go = async () => {
    const ok = await run(async () => (await transferCash(from, to, amount, '', staff?.id), true), 'Money moved');
    if (ok) {
      setAmount(0);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Move money" footer={<><Button block onClick={onClose}>Cancel</Button><Button variant="primary" block disabled={amount <= 0 || from === to || (over && !override)} onClick={go}>Move</Button></>}>
      <div className="space-y-4">
        <AccountSelect label="From" value={from} onChange={(a) => { setFrom(a); setOverride(false); }} />
        <AccountSelect label="To" value={to} onChange={setTo} />
        <Field label="Amount" error={from === to ? 'Pick two different accounts' : undefined}><MoneyInput value={amount} onChange={(v) => { setAmount(v); setOverride(false); }} /></Field>
        <NegativeWarning balance={bal[from] ?? 0} amount={amount} ok={override} onOk={setOverride} verb="Move" />
      </div>
    </Modal>
  );
}
