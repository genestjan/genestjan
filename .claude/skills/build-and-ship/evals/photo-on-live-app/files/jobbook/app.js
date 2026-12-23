// Job book 1.4. Everything is saved in the browser of the shop's phone.
const KEY = 'jobbook';
const VERSION = 1;

export function load() {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (!saved) return { version: VERSION, jobs: [] };
  if (saved.version !== VERSION) throw new Error('Saved by another version');
  return saved;
}

function store(book) {
  localStorage.setItem(KEY, JSON.stringify(book));
}

export function saveJob(book, job) {
  const row = {
    id: job.id ?? crypto.randomUUID(),
    plate: job.plate.trim().toUpperCase(),
    owner: job.owner,
    work: job.work,
    parts: job.parts ?? [],
    total: job.total,
    paid: job.paid ?? 0,
    changed: new Date().toISOString(),
  };
  const jobs = book.jobs.filter((other) => other.id !== row.id).concat(row);
  const next = { ...book, jobs };
  store(next);
  return next;
}

export function backup(book) {
  return new Blob([JSON.stringify(book)], { type: 'application/json' });
}

export async function restore(book, file) {
  const from = JSON.parse(await file.text());
  if (from.version !== VERSION) throw new Error('This backup is from another version');
  const kept = book.jobs.filter((job) => !from.jobs.some((other) => other.id === job.id));
  const next = { ...book, jobs: kept.concat(from.jobs) };
  store(next);
  return next;
}
