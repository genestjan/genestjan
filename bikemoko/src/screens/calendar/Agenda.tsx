import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { bookedMins } from '@/domain/jobs';
import type { Customer, CustomerBike, WorkOrder } from '@/domain/types';
import { JOB_STATUS } from '@/domain/jobs';
import { Badge, Card, cx } from '@/ui/kit';
import { CapacityBar } from './DayTimeline';
import { STATUS_BLOCK, laneOf, type Lane, type LaneMode } from './shared';
import { clock12, minsOfDay } from './timeline';
import { RescheduleModal } from './RescheduleModal';

const OPEN: WorkOrder['status'][] = ['scheduled', 'checked_in', 'in_repair', 'waiting_parts', 'quality_check'];

/** Phone version of the day view: a vertical agenda grouped by mechanic or bay. */
export function Agenda({
  day, lanes, mode, jobs, allJobs, customers, bikes, onSlot,
}: {
  day: Date;
  lanes: Lane[];
  mode: LaneMode;
  jobs: WorkOrder[];
  allJobs: WorkOrder[];
  customers: Map<string, Customer>;
  bikes: Map<string, CustomerBike>;
  onSlot: (lane: Lane) => void;
}) {
  const nav = useNavigate();
  const [moving, setMoving] = useState<WorkOrder | null>(null);
  return (
    <div className="space-y-4">
      {lanes.map((lane) => {
        const list = jobs.filter((j) => laneOf(j, mode) === lane.key).sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
        return (
          <Card key={lane.key} className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {lane.staff && (
                  <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-white" style={{ background: lane.staff.color }}>
                    {lane.staff.name.slice(0, 1)}
                  </span>
                )}
                <span className="font-semibold">{lane.label}</span>
              </div>
              <button onClick={() => onSlot(lane)} className="h-11 rounded-xl px-3 text-sm font-semibold text-brand-text hover:bg-raised">
                Book
              </button>
            </div>
            {lane.staff && lane.capacityMins ? <CapacityBar used={bookedMins(allJobs, lane.staff.id, day)} cap={lane.capacityMins} /> : null}
            {list.length === 0 && <div className="text-sm text-muted">Nothing booked.</div>}
            {list.map((j) => {
              const cust = customers.get(j.customerId);
              const bike = j.bikeId ? bikes.get(j.bikeId) : undefined;
              return (
                <div key={j.id} className={cx('rounded-xl border-l-4', STATUS_BLOCK[j.status])}>
                  <button onClick={() => nav(`/jobs/${j.id}`)} className="flex min-h-[64px] w-full items-center gap-3 px-3 py-2 text-left">
                    <div className="num w-[4.5rem] shrink-0 text-sm font-bold">{clock12(minsOfDay(j.scheduledStart, day))}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{cust?.name ?? 'Customer'}</div>
                      <div className="truncate text-xs text-muted">
                        {j.jobNo} {bike ? `· ${bike.brand} ${bike.model}` : ''}
                      </div>
                    </div>
                    <Badge>{JOB_STATUS[j.status].label}</Badge>
                  </button>
                  {OPEN.includes(j.status) && (
                    <div className="px-3 pb-2">
                      <button onClick={() => setMoving(j)} className="h-11 rounded-lg px-2 text-sm font-semibold text-brand-text hover:bg-raised">
                        Reschedule
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        );
      })}
      {moving && <RescheduleModal job={moving} onClose={() => setMoving(null)} />}
    </div>
  );
}
