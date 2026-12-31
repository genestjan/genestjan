// The page in a browser of its own, for every tool that takes pictures or tests. Time stands still between the pictures: frames that nobody sees are worked out but not drawn, and all pictures are put on one sheet inside the page. So there is nothing to wait for.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const URL_ = process.env.URL ?? 'http://localhost:5240/';

// who: which of them is there first. alone: the other two are not made, which saves some seconds. frozen: time only goes on when a tool says so
export async function open({ who = 'clover', alone = true, frozen = true, url = URL_ } = {}) {
  // a profile of its own that is kept: the shaders compiled last time are still there. A second tool at the same time finds it taken and starts a fresh one
  const how = {
      channel: 'chrome',
      viewport: { width: 900, height: 1000 },
      args: ['--mute-audio', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'],
    },
    b = await chromium.launchPersistentContext('node_modules/.cache/stage', how).catch(async () => {
      const x = await chromium.launch(how),
        c = await x.newContext({ viewport: how.viewport });
      c.on('close', () => x.close());
      return c;
    }),
    p = b.pages()[0] ?? (await b.newPage()),
    errors = new Set();
  p.on('pageerror', (e) => errors.add(String(e.stack).slice(0, 900)));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.add(m.text().slice(0, 700)));
  await p.goto(`${url}#${who}${alone ? '-alone' : ''}`);
  const ready = await p
    .waitForFunction(() => window.__studio?.ready || document.querySelector('.note'), null, { timeout: 40000 })
    .then(() => p.evaluate(() => !!window.__studio?.ready))
    .catch(() => false);
  if (!ready) {
    console.error([...errors].join('\n') || 'she did not appear; is the dev server running (npm run dev)?');
    await b.close();
    process.exit(1);
  }
  await p.evaluate((frozen) => {
    const s = window.__studio;
    s.t = performance.now();
    // n frames of a 60th of a second; unseen ones are reckoned and not drawn
    s.go = (n, unseen = true) => {
      for (let i = 0; i < n; i++) {
        s.fix.blind = unseen && i < n - 2;
        s.t += 1000 / 60;
        s.frame(s.t);
      }
      s.fix.blind = false;
    };
    if (frozen) s.renderer.setAnimationLoop(null);
  }, frozen);
  // Many pictures as one: every shot { want, fix, steps, mood }. steps: how many frames pass before it; none = she stands still and is only looked at
  const sheet = async (shots, { w = 900, h = 1000, cols = 3, file }) => {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const url = await p.evaluate(
      async ([shots, w, h, cols]) => {
        const s = window.__studio,
          cv = Object.assign(document.createElement('canvas'), { width: w * cols, height: h * Math.ceil(shots.length / cols) }),
          c = cv.getContext('2d');
        for (const [i, shot] of shots.entries()) {
          for (const k of ['x', 'y', 'hold', 'blink']) delete s.fix[k];
          Object.assign(s.view.want, shot.want);
          Object.assign(s.fix, shot.fix);
          if (shot.mood) s.one.person.mood.play(shot.mood);
          if (shot.steps) s.go(shot.steps);
          else {
            s.fix.hold = true;
            s.fix.blink ??= 0;
            s.go(2, false);
          }
          c.drawImage(s.renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h, w, h);
          await new Promise((r) => setTimeout(r));
        }
        return cv.toDataURL('image/png');
      },
      [shots, w, h, cols],
    );
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  };
  return { b, p, errors, sheet, close: () => b.close(), say: () => [...errors].join('\n') || 'no errors' };
}

// "yaw,pitch,height,middle,side": how much of her is in the picture (15.2 = all) and which height is in the middle (-5.8 = hers, -1 = her face); the fifth number moves the middle to her left (+) or right (-)
export const view = (text) => {
  const [yaw, pitch = 0.03, tall = 15.2, mid = -5.8, x = 0] = text.split(',').map(Number);
  return { want: { yaw, pitch, zoom: 15.2 / tall }, fix: { y: mid, x } };
};
