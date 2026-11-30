import { useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { payBill, payExpense } from '@/data/actions';
import { useSession } from '@/app/session';
import { ACCOUNTS } from '@/domain/cashflow';
import { Badge, Button, Card, Empty, Field, Money, MoneyInput, PageHeader, Section, Segmented, Stat } from '@/ui/kit';
import { ExpensesTab, BillsTab, HistoryTab, MechanicsTab } from './Tabs';
import { ForecastChart } from './ForecastChart';
import { PayModal, type PayTarget } from './Pay';
import { SetupCard, SetupModal } from './Setup';
import { dayKey, fmtDay, headline } from './helpers';
import { useForecast } from './useForecast';

type Tab = 'bills' | 'expenses' | 'mechanics' | 'history';

export default function CashFlow() {
  const { role } = useSession();
  if (role !== 'owner') return <Empty icon={<Wallet className="h-6 w-6" />} title="Only the owner can see cash flow" />;
  return <CashFlowScreen />;
}

function CashFlowScreen() {
  const { staff } = useSession();
  const [days, setDays] = useState<30 | 60 | 90>(30);
  const [tab, setTab] = useState<Tab>('bills');
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [setup, setSetup] = useState(false);
  const f = useForecast(days);
  const names = useMemo(() => new Map(f.suppliers.map((s) => [s.id, s.name])), [f.suppliers]);
  const supplierName = (id: string) => names.get(id) ?? 'Supplier';
  const head = headline(f.fc, f.buffer, days);
  const today = dayKey(Date.now());

  const upcoming = useMemo(() => {
    const seen = new Set<string>();
    return f.outflows.slice(0, 40).map((o) => {
      const first = !!o.refId && !seen.has(o.refId);
      if (o.refId) seen.add(o.refId);
      const bill = o.kind === 'bill' ? f.bills.find((b) => b.id === o.refId) : undefined;
      const exp = o.kind === 'expense' ? f.expenses.find((e) => e.id === o.refId) : undefined;
      const due = bill?.dueDate ?? (first ? exp?.nextDue : undefined) ?? o.date;
      return { o, bill, exp, first, overdue: o.kind !== 'payout' && dayKey(due) < today };
    }).slice(0, 12);
  }, [f.outflows, f.bills, f.expenses, today]);

  if (!f.hasAccounts) {
    return (
      <div>
        <PageHeader title="Cash Flow" sub="Know where your money is and what is coming" icon={<Wallet className="h-5 w-5" />} />
        <SetupCard accounts={f.accounts} />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Cash Flow"
        sub="Know where your money is and what is coming"
        icon={<Wallet className="h-5 w-5" />}
        actions={<Button variant="ghost" size="sm" onClick={() => setSetup(true)}>Edit opening balances</Button>}
      />

      <div>
        <div className="text-sm font-medium text-muted">Money now</div>
        <div className="num font-display text-[clamp(32px,9vw,48px)] font-bold leading-tight">
          <Money value={f.total} className={f.total < 0 ? 'text-bad' : undefined} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {ACCOUNTS.map((a) => (
            <Stat key={a.id} label={a.name} value={<Money value={f.bal[a.id]} />} tone={f.bal[a.id] < 0 ? 'bad' : undefined} />
          ))}
        </div>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">Forecast</h2>
          <Segmented value={String(days) as '30' | '60' | '90'} onChange={(v) => setDays(Number(v) as 30 | 60 | 90)} options={[{ value: '30', label: '30 days' }, { value: '60', label: '60 days' }, { value: '90', label: '90 days' }]} />
        </div>
        <div className={head.tone === 'ok' ? 'rounded-xl bg-ok/10 px-4 py-3' : 'rounded-xl bg-bad/10 px-4 py-3'}>
          <div className={head.tone === 'ok' ? 'text-lg font-bold text-ok' : 'text-lg font-bold text-bad'}>{head.title}</div>
          {head.due.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-sm">
              <li className="text-muted">Due that day:</li>
              {head.due.map((o, i) => (
                <li key={i} className="flex justify-between gap-3"><span>{o.label}</span><Money value={o.amount} /></li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-4"><ForecastChart fc={f.fc} buffer={f.buffer} /></div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <p className="max-w-md text-xs text-muted">
            {f.hasSales ? 'Future sales are an estimate based on your last 30 days.' : 'No sales history yet, so this assumes no money comes in.'}
          </p>
          <Field label="Safety buffer" hint="Keep at least this much in hand" className="w-44">
            <MoneyInput value={f.buffer} onChange={f.setBuffer} />
          </Field>
        </div>
      </Card>

      <Section title="Coming up">
        {upcoming.length === 0 ? (
          <Empty title="Nothing due" sub="Add supplier bills or planned expenses and they will show here." />
        ) : (
          <Card className="divide-y divide-line p-0">
            {upcoming.map(({ o, bill, exp, first, overdue }, i) => (
              <div key={i} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{o.label}</div>
                  <div className={overdue ? 'text-xs font-semibold text-bad' : 'text-xs text-muted'}>
                    {overdue ? 'Overdue, was due ' : 'Due '}
                    {fmtDay(bill?.dueDate ?? (first ? exp?.nextDue : undefined) ?? o.date)}
                  </div>
                </div>
                <Money value={o.amount} strong className={overdue ? 'text-bad' : undefined} />
                {bill && (
                  <Button size="sm" variant="soft" onClick={() => setPaying({ title: `Pay ${o.label}`, sub: bill.notes, amount: o.amount, max: o.amount, account: 'cash', done: 'Bill paid', go: (a, acc) => payBill(bill.id, a, acc, staff?.id) })}>Pay</Button>
                )}
                {exp && first && (
                  <Button size="sm" variant="soft" onClick={() => setPaying({ title: `Pay ${exp.name}`, sub: 'Bills change, so check the amount.', amount: exp.amount, account: exp.accountId, done: 'Expense paid', go: (a, acc) => payExpense(exp.id, a, acc, staff?.id) })}>Pay</Button>
                )}
                {o.kind === 'payout' && <Button size="sm" variant="soft" onClick={() => setTab('mechanics')}>See</Button>}
                {exp && !first && <Badge>repeat</Badge>}
              </div>
            ))}
          </Card>
        )}
      </Section>

      <div className="space-y-3">
        <div className="overflow-x-auto">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'bills', label: 'Supplier bills' },
              { value: 'expenses', label: 'Planned expenses' },
              { value: 'mechanics', label: 'Mechanic shares' },
              { value: 'history', label: 'History' },
            ]}
          />
        </div>
        {tab === 'bills' && <BillsTab bills={f.bills} supplierName={supplierName} pay={setPaying} />}
        {tab === 'expenses' && <ExpensesTab expenses={f.expenses} pay={setPaying} />}
        {tab === 'mechanics' && <MechanicsTab sales={f.sales} entries={f.entries} refunds={f.refunds} pay={setPaying} />}
        {tab === 'history' && <HistoryTab entries={f.entries} />}
      </div>

      <PayModal target={paying} onClose={() => setPaying(null)} />
      <SetupModal open={setup} onClose={() => setSetup(false)} accounts={f.accounts} />
    </div>
  );
}

