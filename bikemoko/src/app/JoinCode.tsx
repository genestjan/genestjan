// Type the 6-character code from the owner's screen to link this device's cloud login to a staff member.
import { useState } from 'react';
import { Button, Field, Input } from '@/ui/kit';
import { redeemJoinCode, type JoinResult } from '@/data/sync';

/** Letters and digits only, upper case, at most 6. The code never uses 0, O, 1, I or L, so those are dropped too. */
export const cleanJoinCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[01OIL]/g, '').slice(0, 6);

export function JoinCodeForm({ onLinked, big = false }: { onLinked: (r: JoinResult) => void; big?: boolean }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await redeemJoinCode(code);
    setBusy(false);
    if (!r.ok) {
      setCode('');
      return setError(r.error ?? 'That code did not work.');
    }
    onLinked(r);
  };
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Field label="Code from the owner" hint="Six letters and numbers. The owner finds it in Settings, Staff, Link a phone.">
        <Input
          className={big ? 'h-14 text-center font-display text-2xl uppercase tracking-[0.5em]' : 'text-center uppercase tracking-[0.4em]'}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={8}
          value={code}
          onChange={(e) => setCode(cleanJoinCode(e.target.value))}
          aria-label="Join code"
        />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
      <Button type="submit" variant="primary" size={big ? 'lg' : undefined} className={big ? 'h-12' : undefined} block={big} loading={busy} disabled={code.length !== 6}>
        Link this device
      </Button>
    </form>
  );
}
