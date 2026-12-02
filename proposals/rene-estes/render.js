// Renders proposal.html to a Letter PDF and per-page PNG previews.
// Usage: node render.js <outDirForPreviews>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const d = __dirname;
  const shots = process.argv[2] || d;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 816, height: 1056 } });
  await p.goto('file://' + path.join(d, 'proposal.html'), { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.pdf({ path: path.join(d, 'Rene-Estes-Growth-and-Funding-Plan.pdf'), format: 'Letter', printBackground: true });
  const over = await p.$$eval('.page', ps => ps.map((pg, i) => {
    const r = pg.getBoundingClientRect(); let m = 0;
    pg.querySelectorAll('*').forEach(c => {
      if (c.closest('.foot') || c.classList.contains('photo') || c.closest('.cover')) return;
      const bt = c.getBoundingClientRect().bottom - r.top; if (bt > m) m = bt;
    });
    return (i + 1) + ':' + Math.round(m);
  }));
  console.log('content bottom px (limit ~1000):', over.join(' '));
  const ps = await p.$$('.page');
  for (let i = 0; i < ps.length; i++) await ps[i].screenshot({ path: path.join(shots, 'p' + (i + 1) + '.png') });
  await b.close();
})();
