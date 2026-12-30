import { useEffect, useState } from 'preact/hooks'
import { dayOf } from '../../state.ts'

/** The local calendar day. It changes on screen at midnight and when the app is opened again. */
export function useToday(): string {
  const [day, setDay] = useState(dayOf())
  useEffect(() => {
    const look = () => setDay(dayOf())
    const id = setInterval(look, 15_000); document.addEventListener('visibilitychange', look)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', look) }
  }, [])
  return day
}
