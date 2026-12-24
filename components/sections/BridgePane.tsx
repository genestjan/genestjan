'use client';
import { useEffect, useRef, useState } from 'react';
import BridgeBuild from '@/components/canvas/BridgeBuild';

/**
 * The bridge, pinned beside the steps. The step crossing the middle of the
 * screen drives the build, so reading the section is what constructs the span.
 * Its looping animations run only while it is on screen.
 */
export default function BridgePane({ listId, steps }: { listId: string; steps: { n: string; title: string }[] }) {
  const [step, setStep] = useState(-1);
  const [live, setLive] = useState(false);
  const pane = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>(`#${listId} > li`));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = rows.indexOf(e.target as HTMLElement);
        if (i < 0) continue;
        rows.forEach((r, k) => { r.dataset.active = String(k === i); });
        setStep(i);
      }
    }, { rootMargin: '-45% 0px -45% 0px' });
    rows.forEach((el) => io.observe(el));

    const seen = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { rootMargin: '80px' });
    if (pane.current) seen.observe(pane.current);
    return () => { io.disconnect(); seen.disconnect(); };
  }, [listId]);

  return (
    <div ref={pane} className={`bridge-pane lg:col-start-2 lg:row-start-1 lg:self-start ${live ? '' : 'is-asleep'}`}>
      <BridgeBuild step={step} />
      <p className="mono-label mt-4 text-center text-muted">
        <span className="text-signal">{step < 0 ? '00' : steps[step].n}</span>
        {' / '}
        {step < 0 ? 'The gap' : steps[step].title}
      </p>
    </div>
  );
}
