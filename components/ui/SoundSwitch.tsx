'use client';
import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isOn, onSoundChange, setSound } from '@/lib/sound';

/** Sound on or off. Off until somebody presses it. */
export default function SoundSwitch({ withLabel = false }: { withLabel?: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(isOn()); return onSoundChange(setOn); }, []);
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      data-sound-switch
      aria-pressed={withLabel ? undefined : on}
      aria-label={withLabel ? undefined : 'Sound'}
      title={on ? 'Sound is on' : 'Sound is off'}
      onClick={() => setSound(!on)}
      className={`needs-scripts mono-label inline-flex min-h-11 items-center gap-3 transition-colors duration-300 hover:text-current ${withLabel ? 'w-full' : 'min-w-11 justify-center'} ${on ? 'text-current' : 'text-muted'}`}
    >
      <Icon size={18} aria-hidden />
      {withLabel && (on ? 'Sound is on' : 'Sound is off')}
    </button>
  );
}
