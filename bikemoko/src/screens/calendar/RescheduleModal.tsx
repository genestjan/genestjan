import { useState } from 'react';
import { rescheduleJob } from '@/data/actions';
import { useStaff } from '@/data/hooks';
import { BAYS, type WorkOrder } from '@/domain/types';
import { Button, Field, Input, Modal, Select, run } from '@/ui/kit';
import { addMinsISO, fromLocalInput, toLocalInput } from '../repairs/helpers';

/** Move an open job to another day, time, mechanic or bay. Keeps its length. */
export function RescheduleModal({ job, onClose }: { job: WorkOrder; onClose: () => void }) {
  const mechanics = useStaff().filter((s) => s.role === 'mechanic' && s.active);
  const [start, setStart] = useState(() => toLocalInput(job.scheduledStart));
  const [mechanicId, setMechanicId] = useState(job.mechanicId ?? '');
  const [bay, setBay] = useState(job.bay);
  const [busy, setBusy] = useState(false);
  const lengthMins = Math.max(15, Math.round((new Date(job.scheduledEnd).getTime() - new Date(job.scheduledStart).getTime()) / 60_000));

  const save = async () => {
    if (!start) return;
    const s = fromLocalInput(start);
    setBusy(true);
    const r = await run(() => rescheduleJob(job.id, { mechanicId: mechanicId || null, bay, start: s, end: addMinsISO(s, lengthMins) }).then(() => true), `${job.jobNo} rescheduled`);
    setBusy(false);
    if (r) onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Reschedule ${job.jobNo}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" block loading={busy} onClick={save}>
            Save new time
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Date and time">
          <Input type="datetime-local" step={900} value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Mechanic">
          <Select value={mechanicId} onChange={(e) => setMechanicId(e.target.value)}>
            <option value="">Unassigned</option>
            {mechanics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Bay">
          <Select value={bay} onChange={(e) => setBay(e.target.value)}>
            {BAYS.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
