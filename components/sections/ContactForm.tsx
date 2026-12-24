'use client';
import { useEffect, useRef, useState } from 'react';
import MagneticButton from '@/components/ui/MagneticButton';

type Field = { name: string; label: string; type: string; required: boolean; autoComplete?: string };
type State = 'idle' | 'sending' | 'sent' | 'failed' | 'handed-over';

/**
 * The contact form.
 *
 * GitHub Pages serves static files only, so with a key set the form posts to
 * Web3Forms and confirms on the page. Until then it opens the visitor's own
 * email app with the message written, and says so.
 *
 * Send stays off until the script is ready. Pressed too early, a plain form
 * would put the visitor's details in the web address.
 */
export default function ContactForm({
  fields, button, messages, accessKey, email, whatsappLink,
}: {
  fields: Field[];
  button: string;
  messages: { success: string; sending: string; failed: string; handedOver: string; whatsapp: string };
  accessKey: string;
  email: string;
  whatsappLink: string;
}) {
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [state, setState] = useState<State>('idle');
  const [ready, setReady] = useState(false);
  const done = useRef<HTMLParagraphElement>(null);

  useEffect(() => setReady(true), []);
  useEffect(() => { if (state === 'sent') done.current?.focus(); }, [state]);

  const validate = (fd: FormData) => {
    const e: Partial<Record<string, string>> = {};
    for (const f of fields) {
      const v = String(fd.get(f.name) ?? '').trim();
      if (f.required && !v) e[f.name] = 'Please fill this in so I can reply.';
      else if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
        e[f.name] = 'That email address looks incomplete. It needs an @ and an ending like .com.';
      }
    }
    return e;
  };

  const onSubmit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (state === 'sending') return;
    const form = ev.currentTarget;
    const fd = new FormData(form);
    const found = validate(fd);
    setErrors(found);
    const first = fields.find((f) => found[f.name]);
    if (first) {
      form.querySelector<HTMLElement>(`#f-${first.name}`)?.focus();
      return;
    }

    if (!accessKey) {
      const body = fields.map((f) => `${f.label}: ${fd.get(f.name) ?? ''}`).join('\n\n');
      window.location.href =
        `mailto:${email}?subject=${encodeURIComponent('Website enquiry')}&body=${encodeURIComponent(body)}`;
      setState('handed-over');
      return;
    }

    setState('sending');
    fd.append('access_key', accessKey);
    fd.append('subject', 'Website enquiry');
    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), 20000);
    try {
      const res = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd, signal: giveUp.signal });
      setState(res.ok ? 'sent' : 'failed');
    } catch {
      setState('failed');
    } finally {
      clearTimeout(timer);
    }
  };

  if (state === 'sent') {
    return <p ref={done} tabIndex={-1} role="status" className="text-body text-signal">{messages.success}</p>;
  }

  const box =
    'w-full rounded-lg border border-line bg-[rgba(6,8,13,0.6)] px-4 py-3 text-body text-paper placeholder:text-muted focus:border-current';

  return (
    <form onSubmit={onSubmit} method="post" noValidate className="space-y-5">
      {fields.map((f) => {
        const err = errors[f.name];
        const id = `f-${f.name}`;
        const shared = {
          id,
          name: f.name,
          required: f.required,
          autoComplete: f.autoComplete,
          maxLength: f.type === 'textarea' ? 1500 : 200,
          'aria-invalid': !!err,
          'aria-describedby': err ? `${id}-err` : undefined,
          className: box,
        };
        return (
          <div key={f.name}>
            <label htmlFor={id} className="mono-label mb-2 block text-muted">{f.label}</label>
            {f.type === 'textarea' ? <textarea rows={4} {...shared} /> : <input type={f.type} {...shared} />}
            {err && <p id={`${id}-err`} className="mt-2 text-sm text-signal">{err}</p>}
          </div>
        );
      })}
      {/* Bots fill this in, people never see it. */}
      {accessKey && <input type="checkbox" name="botcheck" className="hidden" tabIndex={-1} aria-hidden />}

      <MagneticButton type="submit" disabled={!ready || state === 'sending'} className="w-full justify-center">
        {state === 'sending' ? messages.sending : button}
      </MagneticButton>

      <div role="status" className="empty:!mt-0">
        {(state === 'failed' || state === 'handed-over') && (
          <p className="text-sm leading-relaxed text-signal">
            {state === 'failed' ? messages.failed : messages.handedOver}{' '}
            <a href={`mailto:${email}`} className="underline underline-offset-4">{email}</a>{' '}
            {whatsappLink && (
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                {messages.whatsapp}<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </p>
        )}
      </div>
    </form>
  );
}
