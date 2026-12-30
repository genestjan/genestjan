import { createMark } from './mark3d.js'

/** Full animated logo: grid, glow, 3D mark, BLOOD, CALISTHENICS and MASTER GRAVITY. Fills `host`. */
export function createLockup(host, opt = {}) {
  host.classList.add('lockup')
  host.innerHTML = `<canvas class="lk-grid"></canvas><canvas class="lk-glow"></canvas><canvas class="lk-mark"></canvas>
<div class="lk-name" aria-hidden="true">${[...'CALISTHENICS'].map(c => `<span>${c}</span>`).join('')}</div>
<div class="lk-tag" aria-hidden="true"><i></i><b>${[...'MASTER GRAVITY'].map(c => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('')}</b><i></i></div>`
  const $ = q => host.querySelector(q), name = $('.lk-name'), tag = $('.lk-tag')
  const letters = [...name.children], small = [...tag.querySelectorAll('span')], ticks = [...tag.querySelectorAll('i')]
  const clamp = v => Math.min(1, Math.max(0, v)), pop = x => { x = clamp(x); return 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2 }
  const mark = createMark($('.lk-mark'), {
    ...opt, host, wordmark: true, glow: $('.lk-glow'), grid: $('.lk-grid'),
    onLayout(l) {
      for (const [el, x, y] of [[name, 1000, 807], [tag, 1000, 872]]) { el.style.left = l.x(x) + 'px'; el.style.top = l.y(y) + 'px' }
      host.style.setProperty('--u', l.scale + 'px')
    },
    onFrame({ t, T, pull, yaw, pitch, pulse, slow }) {
      const turn = `translate(-50%,-50%) perspective(900px) rotateY(${yaw}rad) rotateX(${-pitch}rad)`
      name.style.transform = turn; tag.style.transform = turn
      letters.forEach((el, i) => {
        const e = pop((T - 2.45 - i * .045) / .5), w = slow ? 0 : Math.sin(t * 1.6 - i * .5), side = i - 5.5
        el.style.opacity = clamp((T - 2.45 - i * .045) * 5)
        el.style.transform = `translate(${side * pull * 5}%,${(1 - e) * 90 + w * 4 - pulse * 14 * Math.sin(i * 1.7)}%) rotateX(${(1 - e) * -90 + w * 9}deg)`
        el.style.backgroundPosition = `${100 - ((slow ? .3 : t * .32) * 100 - i * 9) % 300}% 0`
      })
      small.forEach((el, i) => {
        const e = clamp((T - 3 - i * .03) / .35), w = slow ? 0 : Math.sin(t * 2.1 - i * .45)
        el.style.opacity = e * (.86 + w * .14); el.style.transform = `translateY(${(1 - e) * 60 + w * 5}%) scale(${1 + pulse * .12})`
      })
      ticks.forEach((el, i) => {
        const e = pop((T - 3.1) / .5), way = i ? 1 : -1, w = slow ? 0 : Math.sin(t * 1.9)
        el.style.transform = `translateX(${way * ((1 - e) * 60 + w * 4 + pull * 22)}px) scaleX(${way * -Math.max(.001, e * (1 + w * .06))})`
      })
    },
  })
  if (!mark) host.classList.add('lk-flat') // no 3D on this device: the page shows the flat logo instead
  return mark
}
