// Needs review: sales the cloud flagged, sales on this device that took stock below zero, and changes the cloud refused.
// The owner marks each one checked; a cashier can read the list.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, ReceiptText, ShieldAlert } from 'lucide-react';
import { Badge, Button, Card, Empty, PageHeader, Segmented, run } from '@/ui/kit';
import { db } from '@/data/db';
import { byId, useCustomers, useLiveQuery, useProducts, useSettings, useStaff } from '@/data/hooks';
import { useSession } from '@/app/session';
import { can } from '@/app/permissions';
import { markParkedChecked, markSaleReviewed, resendVoidWithPin } from '@/data/salesActions';
import type { Sale } from '@/domain/types';
import { OwnerPin, SaleDetail } from '../sales/SaleActions';
import type { ReviewItem } from '../sales/helpers';
import { useReviewItems } from './useReview';

const KIND: Record<ReviewItem['kind'], { label: string; tone: 'warn' | 'bad' | 'info' }> = {
  cloud: { label: 'Flagged by the cloud', tone: 'warn' },
  oversold: { label: 'Sold below zero', tone: 'bad' },
  parked: { label: 'Not saved in the cloud', tone: 'info' },
};

const fmt = (iso: string) => new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Review() {
  const { role, staff } = useSession();
  const items = useReviewItems();
  const settings = useSettings();
  const customers = useCustomers();
  const staffList = useStaff();
  const products = useProducts();
  const pmap = useMemo(() => byId(products), [products]);
  const [filter, setFilter] = useState<'all' | ReviewItem['kind']>('all');
  const [saleId, setSaleId] = useState<string | null>(null);
  const [resend, setResend] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const sale = useLiveQuery(() => (saleId ? db.sales.get(saleId) : undefined), [saleId]) as Sale | undefined;
  const owner = can(role, 'sale.review');
  const shown = (items ?? []).filter((i) => filter === 'all' || i.kind === filter);
  const count = (k: ReviewItem['kind']) => (items ?? []).filter((i) => i.kind === k).length;

  const check = (i: ReviewItem) =>
    run(async () => {
      if (i.kind === 'parked' && i.outboxId != null) await markParkedChecked(i.outboxId, staff?.id ?? null);
      else if (i.saleId) await markSaleReviewed(i.saleId, staff?.id ?? null);
    }, 'Marked as checked');

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ShieldAlert className="h-5 w-5" />}
        title="Needs review"
        sub={owner ? 'Look at each one, fix the stock count if needed, then mark it checked.' : 'The owner checks these. You can see what is waiting.'}
      />
      <div className="overflow-x-auto">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All (${items?.length ?? 0})` },
            { value: 'cloud', label: `Flagged (${count('cloud')})` },
            { value: 'oversold', label: `Below zero (${count('oversold')})` },
            { value: 'parked', label: `Not saved (${count('parked')})` },
          ]}
        />
      </div>
      {items && shown.length === 0 ? (
        <Empty icon={<CheckCircle2 className="h-5 w-5" />} title="Nothing needs review" sub="Sales the cloud flags, stock that goes below zero and changes the cloud refuses show up here." />
      ) : (
        <div className="space-y-3">
          {shown.map((i) => (
            <Card key={i.key} data-testid="review-item">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{i.title}</span>
                    <Badge tone={KIND[i.kind].tone}>{KIND[i.kind].label}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">{i.reason}</p>
                  <p className="mt-0.5 text-xs text-faint">{fmt(i.at)}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {i.saleId && (
                  <Button size="lg" icon={<ReceiptText className="h-4 w-4" />} onClick={() => setSaleId(i.saleId!)}>
                    Open receipt
                  </Button>
                )}
                {[...new Set(i.productIds)].slice(0, 3).map((pid) => (
                  <Link key={pid} to={`/inventory?product=${encodeURIComponent(pid)}`}>
                    <Button size="lg" icon={<ClipboardCheck className="h-4 w-4" />}>
                      Count {pmap.get(pid)?.name ?? 'stock'}
                    </Button>
                  </Link>
                ))}
                {i.action === 'void_sale' && i.outboxId != null && /PIN/i.test(i.reason) && (
                  <Button size="lg" onClick={() => (setPin(''), setResend(resend === i.outboxId ? null : i.outboxId!))}>
                    Type the owner PIN again
                  </Button>
                )}
                {owner && (
                  <Button size="lg" variant="primary" icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => check(i)}>
                    Mark checked
                  </Button>
                )}
              </div>
              {resend === i.outboxId && i.outboxId != null && (
                <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,16rem)_auto] sm:items-end">
                  <OwnerPin value={pin} onChange={setPin} />
                  <Button
                    size="lg"
                    variant="primary"
                    disabled={pin.length < 4}
                    onClick={() => run(async () => (await resendVoidWithPin(i.outboxId!, pin), setResend(null), setPin('')), 'The void will be sent again')}
                  >
                    Send the void again
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {sale && (
        <SaleDetail
          sale={sale}
          open
          onClose={() => setSaleId(null)}
          settings={settings}
          customer={sale.customerId ? customers.find((c) => c.id === sale.customerId) : null}
          staffName={sale.staffId ? staffList.find((s) => s.id === sale.staffId)?.name : undefined}
        />
      )}
    </div>
  );
}
