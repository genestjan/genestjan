'use client';
import { useEffect, useRef, useState } from 'react';

/** Measures an element's width with a ResizeObserver. */
export function useWidth<T extends HTMLElement>(initial = 960) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => setWidth(Math.round(el.getBoundingClientRect().width) || initial);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return { ref, width };
}
