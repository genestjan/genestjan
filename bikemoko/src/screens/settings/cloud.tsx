import { useCallback, useEffect, useState } from 'react';
import { Cloud, CloudOff, LogOut, RefreshCw, Upload } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Modal, Section, run, cx } from '@/ui/kit';
import {
  cloudConfigured, currentLogin, retryFailed, signIn, signOut, syncStatus, unsentCount, uploadLocalSnapshot, type SyncStatus,
} from '@/data/sync';
import { useSession } from '@/app/session';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fail = (msg: string | null) => {
  if (msg) throw new Error(msg);
};

function useCloud() {
  const [login, setLogin] = useState<{ email: string } | null | undefined>(undefined);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const refresh = useCallback(async () => {
    setLogin(await currentLogin());
    setStatus(await syncStatus());
  }, []);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void syncStatus().then(setStatus), 2000);
    return () => clearInterval(t);
  }, [refresh]);
  return { login, status, refresh };
}

export function CloudTab() {
  const { login, status, refresh } = useCloud();
  if (!cloudConfigured()) {
    return (
      <Section title="Cloud">
        <Card className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-raised text-muted">
            <CloudOff className="h-5 w-5" />
          </span>
          <div>
            <div className="font-semibold">Local only</div>
            <p className="mt-0.5 text-sm text-muted">
              This copy of the app keeps everything on this device and does not share it. Your data is safe here. Make a backup on the Data tab before changing phones or computers.
            </p>
          </div>
        </Card>
      </Section>
    );
  }
  return (
    <div className="space-y-8">
      <SignInCard login={login} onChange={refresh} />
      <StatusCard status={status} signedIn={!!login} onChange={refresh} />
      {login && <UploadCard />}
    </div>
  );
}

function SignInCard({ login, onChange }: { login: { email: string } | null | undefined; onChange: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await run(async () => {
      fail(await signIn(email.trim(), password));
      setPassword('');
      await onChange();
    }, 'Signed in');
    setBusy(false);
  };
  return (
    <Section title="Shop cloud login">
      {login ? (
        <Card className="flex flex-wrap items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ok/12 text-ok">
            <Cloud className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Signed in</div>
            <p className="truncate text-sm text-muted">{login.email}</p>
          </div>
          <SignOutButton onChange={onChange} />
        </Card>
      ) : (
        <Card>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <p className="text-sm text-muted">Sign in with the email and password for the shop cloud. Nothing is shared until you do.</p>
            <Field label="Email">
              <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Password">
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={busy || !email.trim() || !password}>Sign in</Button>
          </form>
        </Card>
      )}
    </Section>
  );
}

function StatusCard({ status, signedIn, onChange }: { status: SyncStatus | null; signedIn: boolean; onChange: () => Promise<void> }) {
  const s = status;
  const last = s?.lastSyncedAt ? new Date(s.lastSyncedAt).toLocaleString() : 'Not yet';
  return (
    <Section title="Sync status">
      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Readout label="Waiting to send" value={s ? String(s.pending) : '...'} />
          <Readout label="Failed" value={s ? String(s.failed) : '...'} tone={s && s.failed > 0 ? 'text-bad' : undefined} />
          <Readout label="Last synced" value={last} small />
          <div>
            <div className="text-[13px] font-medium text-muted">Live updates</div>
            <div className="mt-1.5">
              <Badge tone={s?.realtime ? 'ok' : 'neutral'} dot>{s?.realtime ? 'On' : 'Off'}</Badge>
            </div>
          </div>
        </div>
        {!signedIn && <p className="text-sm text-muted">Sign in above to start syncing. Changes wait safely on this device until then.</p>}
        {signedIn && s?.error && <p className="text-sm text-warn">{s.error}. Changes are kept and will be sent when it works again.</p>}
        {s && s.waitingUpdate > 0 && (
          <p className="text-sm text-warn">
            {plural(s.waitingUpdate, 'change')} {s.waitingUpdate === 1 ? 'needs' : 'need'} the shop cloud update (the new schema.sql). {s.waitingUpdate === 1 ? 'It is' : 'They are'} kept on this device and will be sent by {s.waitingUpdate === 1 ? 'itself' : 'themselves'} once the update is done.
          </p>
        )}
        {s && s.failed > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm text-muted">
              {plural(s.failed, 'change')} could not be accepted by the cloud (for example, not enough stock there). Press retry once the cause is fixed.
            </p>
            <Button
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => run(async () => { const n = await retryFailed(); await onChange(); return n; }, 'Queued to try again')}
            >
              Retry failed
            </Button>
          </div>
        )}
      </Card>
    </Section>
  );
}

function Readout({ label, value, small, tone }: { label: string; value: string; small?: boolean; tone?: string }) {
  return (
    <div>
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className={cx('num mt-1 font-bold', small ? 'text-sm' : 'text-2xl', tone)}>{value}</div>
    </div>
  );
}

/** Signing out wipes the shop from this device. Asks first, and warns loudly when changes have not reached the cloud. */
function SignOutButton({ onChange }: { onChange: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [unsent, setUnsent] = useState(0);
  const ask = async () => {
    setUnsent(await unsentCount());
    setOpen(true);
  };
  const go = (force: boolean) =>
    run(async () => {
      fail(await signOut({ force }));
      setOpen(false);
      await onChange();
      window.location.reload();
    }, 'Signed out');
  return (
    <>
      <Button icon={<LogOut className="h-4 w-4" />} onClick={() => void ask()}>Sign out</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sign out and clear this device?"
        footer={
          <>
            <Button className="flex-1" onClick={() => setOpen(false)}>Keep signed in</Button>
            <Button variant="danger" className="flex-1" onClick={() => go(unsent > 0)}>
              {unsent > 0 ? `Sign out and lose ${plural(unsent, 'change')}` : 'Sign out and clear'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Signing out removes the shop's products, sales, jobs and people from this device. They stay safe in the cloud and come back when someone signs in again.
        </p>
        {unsent > 0 && (
          <p className="mt-3 rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm font-medium text-bad">
            {plural(unsent, 'change')} on this device {unsent === 1 ? 'has' : 'have'} not reached the cloud. Signing out now loses {unsent === 1 ? 'it' : 'them'} for good. Connect to the internet and wait until Waiting to send and Failed are both 0.
          </p>
        )}
      </Modal>
    </>
  );
}

function UploadCard() {
  const { staff, role } = useSession();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  return (
    <Section title="First device only">
      <Card className="space-y-3">
        <p className="text-sm text-muted">
          Use this on the first device only, to send its products, stock, staff and customers to an empty shop cloud. The login you are signed in with becomes the owner.
        </p>
        <p className="text-sm font-medium">
          Before you press it, make sure this device has your real data. If it still has the demo data, erase the demo data and import your real products CSV first (Data tab). Otherwise the demo products go to the cloud.
        </p>
        <p className="text-sm text-muted">It works once. If the cloud already has staff or products, it will say no and change nothing.</p>
        <Field label="Setup code" hint="Made in the Supabase SQL editor with: select app.new_setup_token();">
          <Input className="font-mono uppercase tracking-wider" autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </Field>
        <Button icon={<Upload className="h-4 w-4" />} disabled={code.replace(/[^A-Z0-9]/g, '').length !== 16} onClick={() => setOpen(true)}>This device is the first one: upload its data</Button>
      </Card>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Upload this device to the cloud?"
        footer={
          <>
            <Button className="flex-1" onClick={() => setOpen(false)}>Not yet</Button>
            <Button
              variant="primary"
              className="flex-1"
              onClick={() => run(async () => { fail((await uploadLocalSnapshot(role === 'owner' ? staff?.id : undefined, code))?.error ?? null); setOpen(false); setCode(''); }, 'Uploaded. This login is now the owner.')}
            >
              Yes, upload
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Everything on this device goes to the cloud as the shop's starting point. Check that the products and stock are your real ones, not the demo data. You can only do this once.
        </p>
      </Modal>
    </Section>
  );
}
