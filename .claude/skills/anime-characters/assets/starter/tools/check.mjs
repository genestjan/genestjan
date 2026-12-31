// Everything at once, in the running page as a visitor has it: do all three appear, does the selector change them (mouse, keys, two clicks in a row), does the camera turn and come close, how long does a picture take, and does anything complain? -> shots/check.png
import { writeFileSync, mkdirSync } from 'node:fs';
import { open } from './stage.mjs';

const begun = Date.now(),
  s = await open({ alone: false, frozen: false }),
  { p } = s,
  wrong = [],
  say = (ok, text) => {
    console.log(`${ok ? 'ok   ' : 'WRONG'} ${text}`);
    if (!ok) wrong.push(text);
  };
say(true, `the first is seen after ${((Date.now() - begun) / 1000).toFixed(1)} s`);
const t0 = Date.now(),
  all = await p.waitForFunction(() => __studio.CAST.every((c) => c.ready), null, { timeout: 45000 }).then(() => true, () => false); // prettier-ignore
say(all, `all three are there after ${((Date.now() - t0) / 1000).toFixed(1)} s more`);

await p.waitForFunction(() => __studio.rest, null, { timeout: 30000 });

const shown = () =>
  p.evaluate(() => ({
    one: __studio.one.id,
    checked: document.querySelector('[aria-checked="true"]').textContent,
    title: document.title,
    stages: __studio.CAST.filter((c) => c.person?.stage.visible).map((c) => c.id),
  }));
const settled = () => p.waitForFunction(() => !__studio.swap.to && !__studio.swap.wish, null, { timeout: 8000 });
const is = async (id, how) => {
  await settled();
  const o = await shown();
  say(o.one === id && o.checked.toLowerCase() === id && o.stages.join() === id, `${how}: ${o.one}`);
};
// the time between the pictures while something happens
const times = async (what, act) => {
  await p.evaluate(() => {
    const list = (window.__gaps = []);
    let last = performance.now();
    const next = (t) => {
      list.push(t - last);
      last = t;
      if (window.__gaps === list) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
  await act();
  const g = await p.evaluate(() => {
    const l = window.__gaps.slice(2).sort((a, b) => a - b);
    window.__gaps = null;
    return { middle: l[l.length >> 1], worst: l.at(-1), n: l.length };
  });
  say(g.worst < 120, `${what}: ${g.middle.toFixed(1)} ms a picture, the longest ${g.worst.toFixed(0)} ms`);
};
const option = (name) => p.getByRole('radio', { name });

const pictures = [];
const shoot = async () => pictures.push((await p.screenshot()).toString('base64'));
await shoot();
await times('Clover to Claude', async () => {
  await option('Claude').click();
  await settled();
});
await is('claude', 'a click');
await p.waitForTimeout(700);
await shoot();
await times('Claude to Vesper', async () => {
  await p.keyboard.press('3');
  await settled();
});
await is('vesper', 'the key 3');
await p.waitForTimeout(700);
await shoot();
await option('Clover').click();
await p.waitForTimeout(300);
await shoot();
await option('Claude').click();
await is('claude', 'two clicks in a row');
for (const key of '232') {
  await p.keyboard.press(key);
  await p.waitForTimeout(150);
}
await is('claude', 'three keys, there and back');
await option('Claude').focus();
await p.keyboard.press('ArrowLeft');
await is('clover', 'the arrow key');
await times('going round her', async () => {
  await p.mouse.move(300, 400);
  await p.mouse.down();
  await p.mouse.move(700, 430, { steps: 30 });
  await p.mouse.up();
});
await p.mouse.dblclick(450, 400);
await p.waitForTimeout(900);
say((await p.evaluate(() => __studio.view.now.zoom)) > 4, 'a double click goes to her face');
await shoot();
await p.evaluate(() => (__studio.view.want.yaw = Math.PI));
await p.waitForTimeout(700);
const seen = await p.evaluate(
  () =>
    new Promise((done) => {
      const s = __studio,
        was = s.one;
      s.choose('vesper');
      const look = () => (s.one === was ? requestAnimationFrame(look) : done(Math.cos(s.view.now.yaw + s.swap.spin)));
      look();
    }),
);
say(seen < -0.7, 'seen from behind, she changes with her back to the camera too');
await is('vesper', 'after two turns');
await p.evaluate(() => history.replaceState(null, '', location.pathname)); // a name in the address would come first
await p.reload();
await p.waitForFunction(() => window.__studio?.ready);
say((await shown()).one === 'vesper', 'the page opens again, with the one seen last');

const sheet = await p.evaluate(async (list) => {
  const w = 600, h = 667, cv = Object.assign(document.createElement('canvas'), { width: w * 3, height: h * Math.ceil(list.length / 3) }), c = cv.getContext('2d'); // prettier-ignore
  for (const [i, b] of list.entries()) {
    const im = new Image();
    im.src = `data:image/png;base64,${b}`;
    await im.decode();
    c.drawImage(im, (i % 3) * w, Math.floor(i / 3) * h, w, h);
  }
  return cv.toDataURL();
}, pictures);
mkdirSync('shots', { recursive: true });
writeFileSync('shots/check.png', Buffer.from(sheet.split(',')[1], 'base64'));
for (const e of s.errors) say(false, e);
console.log(wrong.length ? `${wrong.length} wrong` : 'all good', '(shots/check.png)');
await s.close();
process.exitCode = wrong.length ? 1 : 0;
