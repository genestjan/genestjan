// Sales history: find a receipt by number, customer or date, reprint it, void it or refund it.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReceiptText, ShieldAlert } from 'lucide-react';
import { Badge, Button, Card, Empty, Field, Input, Money, PageHeader, SearchBox, Segmented } from '@/ui/kit';
import { db } from '@/data/db';
import { byId, useCustomers, useLiveQuery, useSettings, useStaff } from '@/data/hooks';
import { dayKey, manilaNoon } from '@/domain/dates';
import type { Refund, Sale } from '@/domain/types';
import { SaleDetail } from './SaleActions';
import { matchSale, type Range, sinceFor } from './helpers';

const fmt = (iso: string) => new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function SalesHistory() {
  const settings = useSettings();
  const customers = useCustomers();
  const staff = useStaff();
  const [q, setQ] = useState('');
  const [range, setRange] = useState<Range>('7d');
  const [day, setDay] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const since = day ? new Date(`${day}T00:00:00+08:00`).toISOString() : sinceFor(range);
  const until = day ? new Date(new Date(manilaNoon(day)).getTime() + 12 * 3_600_000).toISOString() : '9999';
  const sales = (useLiveQuery(() => db.sales.where('createdAt').between(since, until, true, false).reverse().sortBy('createdAt'), [since, until]) ?? []) as Sale[];
  const refunds = (useLiveQuery(() => db.refunds.toArray(), []) ?? []) as Refund[];
  const cmap = useMemo(() => byId(customers), [customers]);
  const smap = useMemo(() => byId(staff), [staff]);
  const refundsBySale = useMemo(() => {
    const m = new Map<string, Refund[]>();
    for (const r of refunds) m.set(r.saleId, [...(m.get(r.saleId) ?? []), r]);
    return m;
  }, [refunds]);
  const shown = useMemo(() => sales.filter((s) => matchSale(s, q, s.customerId ? cmap.get(s.customerId) : undefined)).slice(0, 300), [sales, q, cmap]);
  const open = shown.find((s) => s.id === openId) ?? sales.find((s) => s.id === openId) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ReceiptText className="h-5 w-5" />}
        title="Sales history"
        sub="Find a receipt to print it again, void a mistake or refund a return."
        actions={
          <Link to="/review">
            <Button size="lg" icon={<ShieldAlert className="h-4 w-4" />}>
              Needs review
            </Button>
          </Link>
        }
      />
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
        <Field label="Search">
          <SearchBox value={q} onChange={(e) => setQ(e.target.value)} onClear={() => setQ('')} placeholder="Receipt number, customer name or phone" aria-label="Search sales" />
        </Field>
        <Field label="Day">
          <Input type="date" value={day} max={dayKey(new Date())} onChange={(e) => setDay(e.target.value)} aria-label="Pick a day" />
        </Field>
        <div className="overflow-x-auto">
          <Segmented<Range>
            value={day ? ('day' as Range) : range}
            onChange={(r) => (setDay(''), setRange(r))}
            options={[
              { value: 'today', label: 'Today' },
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
              { value: 'all', label: 'All' },
            ]}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty icon={<ReceiptText className="h-5 w-5" />} title={q || day ? 'No sales match' : 'No sales in this period'} sub={q || day ? 'Try another receipt number, name or day.' : 'Sales made at the POS show up here.'} />
      ) : (
        <Card pad={false} className="divide-y divide-line/70 overflow-hidden">
          {shown.map((s) => {
            const rs = refundsBySale.get(s.id) ?? [];
            const refunded = rs.reduce((t, r) => t + r.amount, 0);
            const cust = s.customerId ? cmap.get(s.customerId) : undefined;
            return (
              <button
                key={s.id}
                onClick={() => setOpenId(s.id)}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-raised"
                data-testid="sale-row"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num font-semibold">{s.receiptNo}</span>
                    {s.workOrderId && <Badge tone="info">Repair</Badge>}
                    {s.voided && <Badge tone="bad">Voided</Badge>}
                    {!s.voided && refunded > 0 && <Badge tone="warn">{refunded >= s.total ? 'Refunded' : 'Part refunded'}</Badge>}
                    {s.reviewStock && !s.reviewedAt && <Badge tone="warn">Needs review</Badge>}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {fmt(s.createdAt)}
                    {cust ? ` · ${cust.name}` : ''}
                    {s.staffId && smap.get(s.staffId) ? ` · ${smap.get(s.staffId)!.name}` : ''}
                  </div>
                </div>
                <div className="text-right">
                  <Money value={s.total - refunded} strong className={s.voided ? 'text-faint line-through' : undefined} />
                  <div className="text-xs text-faint">
                    {s.lines.reduce((t, l) => t + l.qty, 0)} item{s.lines.reduce((t, l) => t + l.qty, 0) === 1 ? '' : 's'}
                  </div>
                </div>
              </button>
            );
          })}
        </Card>
      )}
      {shown.length === 300 && <p className="text-sm text-muted">Showing the newest 300. Search or pick a day to narrow it down.</p>}

      {open && (
        <SaleDetail
          sale={open}
          open
          onClose={() => setOpenId(null)}
          settings={settings}
          customer={open.customerId ? cmap.get(open.customerId) : null}
          staffName={open.staffId ? smap.get(open.staffId)?.name : undefined}
        />
      )}
    </div>
  );
}
