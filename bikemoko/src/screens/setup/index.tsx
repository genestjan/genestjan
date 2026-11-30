// First-run Setup wizard. Shown instead of the app whenever this device has no active staff.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Cloud, CloudOff, Plus, Smartphone, Store, Trash2 } from 'lucide-react';
import { Wordmark } from '@/brand/Logo';
import { Button, Card, Field, Input, Segmented, Select, cx, toast } from '@/ui/kit';
import { db } from '@/data/db';
import { DEFAULT_SETTINGS, seedIfEmpty } from '@/data/seed';
import { cloudConfigured, currentLogin, linkMyLogin, listUnlinkedStaff, pullNow, signIn, signOut, uploadLocalSnapshot } from '@/data/sync';
import { setDevicePrefix, uid } from '@/domain/util';
import { useSession } from '@/app/session';
import type { Staff } from '@/domain/types';
import { commitOwnerSetup, rollbackSetup, type OwnerSetup, type Written } from './commit';
import {
  cleanDeviceCode, deviceKind, firstTeamError, localDocNos, suggestDeviceCode, usedDeviceCodes, validatePinPair, type StaffDraft, type TeamRole,
} from './helpers';

type Step = 'welcome' | 'owner' | 'shop' | 'team' | 'finish' | 'done' | 'j-login' | 'j-pick' | 'j-sync' | 'j-device';

const OWNER_STEPS: { id: Step; label: string }[] = [
  { id: 'owner', label: 'You' },
  { id: 'shop', label: 'The shop' },
  { id: 'team', label: 'Your team' },
  { id: 'finish', label: 'Finish' },
];
const JOIN_STEPS: { id: Step; label: string }[] = [
  { id: 'j-login', label: 'Sign in' },
  { id: 'j-pick', label: 'Who are you' },
  { id: 'j-sync', label: 'Get the shop' },
  { id: 'j-device', label: 'This device' },
];

const ROLE_OPTIONS: { value: TeamRole; label: string }[] = [
  { value: 'cashier', label: 'Cashier' },
  { value: 'advisor', label: 'Advisor' },
  { value: 'mechanic', label: 'Mekaniko' },
  { value: 'warehouse', label: 'Warehouse' },
];

const BIG_INPUT = 'h-12 text-base';
const PIN_INPUT = 'h-14 text-center text-2xl tracking-[0.6em]';

const alreadyHasData = (m: string) => /already has data/i.test(m);
const alreadyLinked = (m: string) => /already linked to a staff member/i.test(m);

export function SetupWizard({ onDone }: { onDone: () => void }) {
  const nav = useNavigate();
  const { setStaffId } = useSession();
  const cloud = cloudConfigured();
  const [step, setStep] = useState<Step>('welcome');

  // Owner path
  const [ownerId] = useState(uid);
  const [ownerName, setOwnerName] = useState('Rogel Bito-on');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [shopName, setShopName] = useState(DEFAULT_SETTINGS.shopName);
  const [address, setAddress] = useState(DEFAULT_SETTINGS.address);
  const [phone, setPhone] = useState('');
  const [device, setDevice] = useState('PC1');
  const [team, setTeam] = useState<StaffDraft[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinInstead, setJoinInstead] = useState(false);
  const [written, setWritten] = useState<Written | null>(null);

  // Join path
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string; role: string }[] | null>(null);
  const [pick, setPick] = useState<{ id: string; name: string; role: string } | null>(null);
  const [staffPin, setStaffPin] = useState('');
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [pulled, setPulled] = useState(false);
  const [pullErr, setPullErr] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('PH1');
  const [note, setNote] = useState(false);

  const go = (s: Step) => {
    setError(null);
    setStep(s);
    document.getElementById('setup-scroll')?.scrollTo({ top: 0 });
  };

  const steps = step.startsWith('j-') ? JOIN_STEPS : OWNER_STEPS;
  const idx = steps.findIndex((s) => s.id === step);

  const setup: OwnerSetup = { ownerId, ownerName, ownerPin: pin, shopName, address, phone, device, team };

  // ---------- Owner path ----------

  const next = () => {
    let e: string | null = null;
    if (step === 'owner') e = !ownerName.trim() ? 'Type your name.' : validatePinPair(pin, pin2);
    if (step === 'shop') e = !shopName.trim() ? 'Type the shop name.' : !cleanDeviceCode(device) ? 'Type a device code, for example PC1.' : null;
    if (step === 'team') e = firstTeamError(pin, team);
    if (e) return setError(e);
    go(step === 'owner' ? 'shop' : step === 'shop' ? 'team' : 'finish');
  };

  const finishOwner = async () => {
    setBusy(true);
    setError(null);
    let w: Written | null = null;
    try {
      if (cloud) {
        if (!signedInAs) {
          if (!email.trim() || !password) throw new Error('Type the email and password for the shop cloud.');
          const r = await signIn(email.trim(), password);
          if (r) throw new Error(r);
          setSignedInAs(email.trim());
          setPassword('');
        }
        w = await commitOwnerSetup(setup, false);
        setWritten(w);
        const up = await uploadLocalSnapshot(ownerId);
        if (up) {
          await rollbackSetup(w);
          setWritten(null);
          setJoinInstead(alreadyHasData(up));
          throw new Error(alreadyHasData(up) ? 'The cloud already has a shop in it, so nothing was changed.' : up);
        }
      } else {
        w = await commitOwnerSetup(setup, true);
        setWritten(w);
      }
      go('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const enterApp = (staffId: string | null, to = '/') => {
    if (staffId) setStaffId(staffId);
    onDone();
    nav(to, { replace: true });
  };

  const demo = async () => {
    setBusy(true);
    try {
      if (!(await seedIfEmpty())) throw new Error('This device already has shop data, so the demo was not loaded.');
      const owner = (await db.staff.toArray()).find((s) => s.role === 'owner' && s.active);
      enterApp(owner?.id ?? null);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  // ---------- Join path ----------

  const startJoin = async () => {
    setNote(false);
    const login = await currentLogin();
    setSignedInAs(login?.email ?? null);
    go('j-login');
  };

  const joinSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!signedInAs) {
        if (!email.trim() || !password) throw new Error('Type the email and password for this device.');
        const r = await signIn(email.trim(), password);
        if (r) throw new Error(r);
        setSignedInAs(email.trim());
        setPassword('');
      }
      setPeople(null);
      const list = await listUnlinkedStaff();
      if (list === null) throw new Error('Could not get the list of people. Check the internet and try again.');
      setPeople(list);
      go('j-pick');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const joinLink = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    const r = await linkMyLogin(pick.id, staffPin);
    setBusy(false);
    if (r && !alreadyLinked(r)) {
      setStaffPin('');
      return setError(r);
    }
    setLinkedId(r ? null : pick.id);
    setPulled(false);
    go('j-sync');
  };

  const doPull = useCallback(async () => {
    setPullErr(null);
    setProgress([0, 1]);
    const r = await pullNow((d, n) => setProgress([d, n]));
    if (r.error) return setPullErr(r.error);
    if (r.skipped) return setPullErr('This device has changes waiting to send, so it cannot download yet. Try again in a moment.');
    if ((await db.staff.filter((s) => s.active).count()) === 0) return setPullErr('The download finished but no staff came with it. Ask the owner to check the shop cloud.');
    setPulled(true);
  }, []);

  useEffect(() => {
    if (step !== 'j-sync' || pulled) return;
    void doPull();
  }, [step, pulled, doPull]);

  const toDevice = async () => {
    setJoinCode(suggestDeviceCode(usedDeviceCodes(await localDocNos()), deviceKind()));
    go('j-device');
  };

  const finishJoin = async () => {
    const code = cleanDeviceCode(joinCode);
    if (!code) return setError('Type a device code, for example PH1.');
    setDevicePrefix(code);
    const me: Staff | undefined = linkedId ? await db.staff.get(linkedId) : undefined;
    toast.ok(me ? `Welcome, ${me.name.split(' ')[0]}` : 'Shop ready. Choose who you are.');
    enterApp(me?.id ?? null, me?.role === 'mechanic' ? '/my-jobs' : '/');
  };

  const switchToJoin = async () => {
    // Nothing from this wizard is left behind, so the pulled shop is the only one on this device.
    if (written) await rollbackSetup(written);
    setWritten(null);
    setJoinInstead(false);
    setLinkedId(null);
    await startJoin();
  };

  // ---------- Screens ----------

  const addRow = () =>
    setTeam((t) => [...t, { id: uid(), name: '', role: 'cashier', pin: '', laborSharePct: 65, dailyCapacityMins: 480 }]);
  const patchRow = (id: string, p: Partial<StaffDraft>) => setTeam((t) => t.map((r) => (r.id === id ? { ...r, ...p } : r)));

  let body: ReactNode = null;
  let actions: ReactNode = null;

  if (step === 'welcome') {
    body = (
      <div className="animate-in space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Welcome to Bikemoko</h1>
          <p className="mt-2 text-base text-muted">Let us get this device ready. It takes about three minutes. What would you like to do?</p>
        </div>
        <div className="grid gap-3">
          <ChoiceTile icon={<Store className="h-7 w-7" />} title="Set up the shop" sub="I am the owner and this is the first device." onClick={() => go('owner')} />
          <ChoiceTile
            icon={<Smartphone className="h-7 w-7" />}
            title="Join the shop"
            sub="The shop is already set up. This is a staff phone or another computer."
            badge={cloud ? undefined : 'Needs the cloud'}
            onClick={() => (cloud ? void startJoin() : setNote((v) => !v))}
          />
        </div>
        {note && !cloud && (
          <Card className="flex items-start gap-3">
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
            <p className="text-sm text-muted">
              The cloud is not switched on in this copy of the app, so devices cannot share the shop yet. You can still set up the shop on this device. Ask the person who built the app to switch the cloud on, then come back and choose Join.
            </p>
          </Card>
        )}
        {!cloud && (
          <button disabled={busy} onClick={() => void demo()} className="mx-auto block min-h-[44px] px-4 text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
            Try the demo instead
          </button>
        )}
      </div>
    );
  } else if (step === 'owner') {
    body = (
      <StepCard title="Who is the owner?" sub="This is you. You will use this name and PIN to open the app.">
        <Field label="Your name">
          <Input className={BIG_INPUT} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Choose a 4-number PIN" hint="Pick numbers only you know. Not 1234, 0000 or 1111.">
          <Input className={PIN_INPUT} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="PIN" />
        </Field>
        <Field label="Type the PIN again">
          <Input className={PIN_INPUT} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} aria-label="PIN again" />
        </Field>
      </StepCard>
    );
  } else if (step === 'shop') {
    body = (
      <StepCard title="Tell us about the shop" sub="This shows on receipts and estimates. You can change it later in Settings.">
        <Field label="Shop name">
          <Input className={BIG_INPUT} value={shopName} onChange={(e) => setShopName(e.target.value)} />
        </Field>
        <Field label="Address">
          <Input className={BIG_INPUT} value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Phone number" hint="Optional.">
          <Input className={BIG_INPUT} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Code for this device" hint="A short name for this computer or phone, for example PC1. It goes on receipt and job numbers.">
          <Input className={cx(BIG_INPUT, 'uppercase')} value={device} maxLength={6} onChange={(e) => setDevice(e.target.value)} />
        </Field>
      </StepCard>
    );
  } else if (step === 'team') {
    body = (
      <StepCard title="Add your team" sub="Everyone who uses the app gets their own PIN. You can skip this and add people later in Settings.">
        {team.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Nobody added yet. Press the button below to add a person.</p>}
        {team.map((r, i) => (
          <div key={r.id} className="space-y-3 rounded-2xl border border-line bg-raised/50 p-3.5">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-muted">Person {i + 1}</div>
              <button onClick={() => setTeam((t) => t.filter((x) => x.id !== r.id))} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-raised hover:text-bad" aria-label={`Remove person ${i + 1}`}>
                <Trash2 className="h-5 w-5" />
              </button>
            </div>
            <Field label="Name">
              <Input className={BIG_INPUT} value={r.name} onChange={(e) => patchRow(r.id, { name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Job">
                <Select className={BIG_INPUT} value={r.role} onChange={(e) => patchRow(r.id, { role: e.target.value as TeamRole })}>
                  {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </Field>
              <Field label="PIN (4 numbers)">
                <Input className={cx(BIG_INPUT, 'text-center tracking-[0.4em]')} type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={r.pin} onChange={(e) => patchRow(r.id, { pin: e.target.value.replace(/\D/g, '') })} />
              </Field>
            </div>
            {r.role === 'mechanic' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Labour share" hint="65/35: the mechanic keeps 65 and the shop keeps 35.">
                  <Segmented<'65' | '100'>
                    value={String(r.laborSharePct) as '65' | '100'}
                    onChange={(v) => patchRow(r.id, { laborSharePct: v === '100' ? 100 : 65 })}
                    options={[{ value: '65', label: '65 / 35' }, { value: '100', label: '100 / 0' }]}
                  />
                </Field>
                <Field label="Work minutes per day" hint="480 is eight hours.">
                  <Input className={BIG_INPUT} type="number" inputMode="numeric" min={0} value={r.dailyCapacityMins} onChange={(e) => patchRow(r.id, { dailyCapacityMins: Number(e.target.value) })} />
                </Field>
              </div>
            )}
          </div>
        ))}
        <Button size="lg" className="h-12" block icon={<Plus className="h-5 w-5" />} onClick={addRow}>Add a person</Button>
      </StepCard>
    );
  } else if (step === 'finish') {
    body = (
      <StepCard title={cloud ? 'Connect to the shop cloud' : 'Ready to finish'} sub={cloud ? 'Sign in with the email and password for the shop cloud. This login becomes the owner, so other phones can join later.' : 'Here is what will be saved on this device.'}>
        <ul className="space-y-1.5 rounded-2xl bg-raised/60 p-4 text-sm">
          <li><span className="text-muted">Owner:</span> <b>{ownerName.trim()}</b></li>
          <li><span className="text-muted">Shop:</span> <b>{shopName.trim()}</b></li>
          <li><span className="text-muted">This device:</span> <b className="num">{cleanDeviceCode(device)}</b></li>
          <li><span className="text-muted">Team:</span> <b>{team.length === 0 ? 'Just you for now' : `${team.length} more ${team.length === 1 ? 'person' : 'people'}`}</b></li>
          <li><span className="text-muted">Price list:</span> <b>The standard repair services are added for you</b></li>
        </ul>
        {cloud && (
          signedInAs ? (
            <p className="flex items-center gap-2 text-sm text-ok"><Cloud className="h-4 w-4" /> Signed in as {signedInAs}</p>
          ) : (
            <>
              <Field label="Email">
                <Input className={BIG_INPUT} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password">
                <Input className={BIG_INPUT} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            </>
          )
        )}
        {joinInstead && (
          <Button size="lg" className="h-12" block variant="soft" icon={<Smartphone className="h-5 w-5" />} onClick={() => void switchToJoin()}>
            This shop is already set up: join instead
          </Button>
        )}
      </StepCard>
    );
  } else if (step === 'done') {
    body = (
      <div className="animate-in space-y-6 py-6 text-center">
        <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-ok/15 text-ok"><Check className="h-10 w-10" /></span>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">You are all set</h1>
          <p className="mx-auto mt-2 max-w-sm text-base text-muted">
            {shopName.trim()} is ready on this device{cloud ? ' and saved to the cloud' : ''}. Welcome, {ownerName.trim().split(' ')[0]}.
          </p>
        </div>
        <Button variant="primary" size="xl" block onClick={() => enterApp(ownerId)}>Open the dashboard</Button>
      </div>
    );
  } else if (step === 'j-login') {
    body = (
      <StepCard title="Sign in to the shop cloud" sub="Use the email and password made for this device. The owner can give them to you.">
        {signedInAs ? (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-raised/60 p-4">
            <Cloud className="h-5 w-5 text-ok" />
            <div className="min-w-0 flex-1 text-sm"><div className="font-semibold">Signed in</div><div className="truncate text-muted">{signedInAs}</div></div>
            <Button onClick={() => void signOut().then(() => setSignedInAs(null))}>Use a different login</Button>
          </div>
        ) : (
          <>
            <Field label="Email">
              <Input className={BIG_INPUT} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Password">
              <Input className={BIG_INPUT} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </>
        )}
      </StepCard>
    );
  } else if (step === 'j-pick') {
    body = (
      <StepCard title={pick ? `Enter the PIN for ${pick.name}` : 'Who are you?'} sub={pick ? 'Type your own 4-number PIN.' : 'Tap your name.'}>
        {!pick ? (
          people && people.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {people.map((p) => (
                <button key={p.id} onClick={() => { setPick(p); setStaffPin(''); setError(null); }} className="flex min-h-[88px] flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-raised p-4 text-center transition hover:border-brand/50 active:scale-[0.98]">
                  <span className="text-base font-semibold leading-tight">{p.name}</span>
                  <span className="text-xs capitalize text-faint">{p.role}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-dashed border-line p-5 text-sm text-muted">
              <p>Nobody is waiting to be linked. This usually means this login is already linked to a person.</p>
              <Button size="lg" className="h-12" block variant="primary" onClick={() => { setLinkedId(null); setPulled(false); go('j-sync'); }}>Continue and download the shop</Button>
            </div>
          )
        ) : (
          <Input className={PIN_INPUT} type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus value={staffPin} onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, ''))} aria-label="Staff PIN" />
        )}
      </StepCard>
    );
  } else if (step === 'j-sync') {
    const pct = Math.round((progress[0] / progress[1]) * 100);
    body = (
      <StepCard title={pulled ? 'The shop is on this device' : 'Getting the shop'} sub={pulled ? 'Products, stock, people and jobs are downloaded.' : 'This can take a minute. Keep the app open.'}>
        <div className="h-3 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuenow={pulled ? 100 : pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pulled ? 100 : pct}%` }} />
        </div>
        <p className="num text-sm text-muted">{pulled ? 'Done' : pullErr ? 'Stopped' : `${pct}%`}</p>
        {pullErr && (
          <div className="space-y-3">
            <p className="text-sm text-bad">{pullErr}</p>
            <Button size="lg" className="h-12" block onClick={() => void doPull()}>Try again</Button>
          </div>
        )}
      </StepCard>
    );
  } else if (step === 'j-device') {
    body = (
      <StepCard title="Name this device" sub="A short code for this phone or computer. It goes on receipt and job numbers so they never clash with another device.">
        <Field label="Device code" hint="We picked the next free one. You can change it.">
          <Input className={cx(BIG_INPUT, 'uppercase')} value={joinCode} maxLength={6} onChange={(e) => setJoinCode(e.target.value)} />
        </Field>
      </StepCard>
    );
  }

  // Action bar
  const ownerNav = step === 'owner' || step === 'shop' || step === 'team';
  if (ownerNav) {
    actions = (
      <>
        <Button size="lg" className="h-14 px-5" icon={<ArrowLeft className="h-5 w-5" />} onClick={() => go(step === 'owner' ? 'welcome' : step === 'shop' ? 'owner' : 'shop')} aria-label="Back">Back</Button>
        <Button size="lg" variant="primary" className="h-14 flex-1 text-base" onClick={next}>
          {step === 'team' && team.length === 0 ? 'Skip for now' : 'Next'} <ArrowRight className="ml-2 h-5 w-5" />
        </Button>
      </>
    );
  } else if (step === 'finish') {
    actions = (
      <>
        <Button size="lg" className="h-14 px-5" icon={<ArrowLeft className="h-5 w-5" />} disabled={busy} onClick={() => go('team')}>Back</Button>
        <Button size="lg" variant="primary" className="h-14 flex-1 text-base" loading={busy} onClick={() => void finishOwner()}>{cloud ? 'Connect and finish' : 'Finish setup'}</Button>
      </>
    );
  } else if (step === 'j-login') {
    actions = (
      <>
        <Button size="lg" className="h-14 px-5" icon={<ArrowLeft className="h-5 w-5" />} onClick={() => go('welcome')}>Back</Button>
        <Button size="lg" variant="primary" className="h-14 flex-1 text-base" loading={busy} onClick={() => void joinSignIn()}>{signedInAs ? 'Continue' : 'Sign in'}</Button>
      </>
    );
  } else if (step === 'j-pick') {
    actions = (
      <>
        <Button size="lg" className="h-14 px-5" icon={<ArrowLeft className="h-5 w-5" />} onClick={() => (pick ? (setPick(null), setStaffPin(''), setError(null)) : go('j-login'))}>Back</Button>
        {pick && <Button size="lg" variant="primary" className="h-14 flex-1 text-base" loading={busy} disabled={staffPin.length !== 4} onClick={() => void joinLink()}>Link and continue</Button>}
      </>
    );
  } else if (step === 'j-sync') {
    actions = <Button size="lg" variant="primary" className="h-14 flex-1 text-base" disabled={!pulled} onClick={() => void toDevice()}>Next</Button>;
  } else if (step === 'j-device') {
    actions = <Button size="lg" variant="primary" className="h-14 flex-1 text-base" onClick={() => void finishJoin()}>Open the app</Button>;
  }

  const showRail = step !== 'welcome' && step !== 'done' && idx >= 0;

  return (
    <div id="setup-scroll" className="grain h-full overflow-y-auto">
      <div className="mx-auto grid min-h-full max-w-5xl gap-10 px-4 pb-32 pt-6 lg:grid-cols-[280px_1fr] lg:px-8 lg:pt-12">
        <aside className="hidden lg:block">
          <Wordmark size={40} />
          <p className="mt-6 text-sm text-muted">Inventory, point of sale and repairs for Bikemoko.</p>
          {showRail && (
            <ol className="mt-10 space-y-1">
              {steps.map((s, i) => (
                <li key={s.id} className={cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium', i === idx ? 'bg-brand-soft text-brand' : i < idx ? 'text-ink' : 'text-faint')}>
                  <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold', i < idx ? 'bg-ok/15 text-ok' : i === idx ? 'bg-brand text-brand-ink' : 'bg-raised')}>
                    {i < idx ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  {s.label}
                </li>
              ))}
            </ol>
          )}
        </aside>
        <main className="mx-auto w-full max-w-xl">
          <div className="mb-6 flex justify-center lg:hidden"><Wordmark size={34} /></div>
          {showRail && (
            <div className="mb-5 lg:hidden">
              <div className="mb-2 flex items-baseline justify-between text-xs font-semibold text-muted">
                <span>Step {idx + 1} of {steps.length}</span>
                <span>{steps[idx].label}</span>
              </div>
              <div className="flex gap-1.5">
                {steps.map((s, i) => <span key={s.id} className={cx('h-1.5 flex-1 rounded-full', i <= idx ? 'bg-brand' : 'bg-line')} />)}
              </div>
            </div>
          )}
          {body}
          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm font-medium text-bad">{error}</p>
          )}
        </main>
      </div>
      {actions && (
        <div className="safe-b fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-xl">
          <div className="mx-auto max-w-5xl px-4 py-3 lg:grid lg:grid-cols-[280px_1fr] lg:gap-10 lg:px-8">
            <div className="mx-auto flex w-full max-w-xl gap-3 lg:col-start-2">{actions}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function StepCard({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="animate-in">
      <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
      <p className="mb-5 mt-1.5 text-base text-muted">{sub}</p>
      <Card className="space-y-4">{children}</Card>
    </div>
  );
}

function ChoiceTile({ icon, title, sub, badge, onClick }: { icon: ReactNode; title: string; sub: string; badge?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex min-h-[112px] items-center gap-4 rounded-3xl border border-line bg-surface p-5 text-left transition hover:border-brand/60 active:scale-[0.99]">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-bold">{title}</span>
        {badge && <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-raised px-2.5 py-0.5 text-[11px] font-semibold text-muted">{badge}</span>}
        <span className="mt-1 block text-sm text-muted">{sub}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
    </button>
  );
}
