'use client';
import { useState } from 'react';

/**
 * Filters the cards that are already on the page. The cards themselves are
 * plain markup, so all of them show when scripts are off.
 */
export default function WorkFilter({ filters, listId }: { filters: string[]; listId: string }) {
  const [filter, setFilter] = useState(filters[0]);
  const [count, setCount] = useState('');

  const pick = (f: string) => {
    setFilter(f);
    const cards = Array.from(document.querySelectorAll<HTMLElement>(`#${listId} > li`));
    let shown = 0;
    for (const c of cards) {
      const show = f === filters[0] || (c.dataset.cats ?? '').split('|').includes(f);
      if (show) shown += 1;
      c.hidden = !show;
      c.classList.remove('card-in');
      if (show) { void c.offsetWidth; c.classList.add('card-in'); }
    }
    setCount(`Showing ${shown} of ${cards.length}`);
  };

  return (
    <div role="group" aria-label="Filter work by type" className="needs-scripts mt-10 flex flex-wrap gap-2">
      {filters.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={filter === f}
          onClick={() => pick(f)}
          className={`mono-label min-h-11 rounded-full border px-4 py-2 transition-colors duration-300 ${
            filter === f ? 'border-current text-current' : 'border-line text-muted hover:text-paper'
          }`}
        >
          {f}
        </button>
      ))}
      <span role="status" className="sr-only">{count}</span>
    </div>
  );
}
