// The three at the lower edge. A click, the arrow keys while it has the focus, or 1, 2, 3 anywhere. pick(id) is only told; whoever shows her says so with show(id) and busy(id, on).
export function createSelector(cast, pick) {
  const box = document.createElement('div'),
    turns = {};
  box.className = 'selector';
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Character');
  box.style.setProperty('--n', cast.length);
  const buttons = cast.map(({ id, name, colour, emblem }, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = `${name} (${i + 1})`;
    b.style.setProperty('--colour', colour);
    b.setAttribute('role', 'radio');
    b.innerHTML = `<i aria-hidden="true"><svg viewBox="-15 -15 30 30"><g>${emblem}</g></svg></i><span>${name}</span>`;
    b.onclick = (e) => {
      pick(id);
      if (e.detail) b.blur(); // clicked and not typed: the keys belong to the page again
    };
    box.append(b);
    return b;
  });
  const now = () => buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true');
  box.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (now() + step + cast.length) % cast.length;
    pick(cast[i].id);
    buttons[i].focus();
  });
  addEventListener('keydown', (e) => {
    const one = cast[+e.key - 1];
    if (one && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) pick(one.id);
  });
  document.body.append(box);
  return {
    show(id) {
      const i = cast.findIndex((c) => c.id === id);
      turns[id] = (turns[id] ?? -1) + 1;
      document.documentElement.style.setProperty('--own', cast[i].colour);
      document.title = cast[i].name;
      box.style.setProperty('--at', i);
      buttons.forEach((b, k) => {
        b.setAttribute('aria-checked', String(k === i));
        b.tabIndex = k === i ? 0 : -1;
      });
      buttons[i].style.setProperty('--turn', `${turns[id] * 360}deg`);
    },
    busy: (id, on) => buttons[cast.findIndex((c) => c.id === id)].setAttribute('aria-busy', String(on)),
  };
}
