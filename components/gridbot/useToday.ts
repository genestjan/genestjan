'use client';
import { useEffect, useState } from 'react';
import { AS_OF } from './dates';

/** The visitor's real date. The server render uses 15 Dec 2026, then the client corrects it. */
export function useToday(): Date {
  const [today, setToday] = useState<Date>(AS_OF);
  useEffect(() => {
    const n = new Date();
    setToday(new Date(n.getFullYear(), n.getMonth(), n.getDate()));
  }, []);
  return today;
}
