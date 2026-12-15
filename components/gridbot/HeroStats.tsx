'use client';
import { gridbot } from '@/lib/content';
import GlassCard from '@/components/ui/GlassCard';
import { useToday } from './useToday';
import { dayNumber, fill } from './dates';

export default function HeroStats() {
  const today = useToday();
  const n = Math.max(1, dayNumber(today));
  return (
    <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
      {gridbot.hero.stats.map((s) => (
        <li key={s.small}>
          <GlassCard tilt={false} className="h-full !p-4 sm:!p-6">
            <p className="font-display text-2xl font-bold text-paper sm:text-h3">{fill(s.big, { n })}</p>
            <p className="mt-2 text-sm leading-snug text-muted">{s.small}</p>
          </GlassCard>
        </li>
      ))}
    </ul>
  );
}
