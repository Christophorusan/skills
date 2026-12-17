// Animated tours over real app screenshots: a cursor clicks through the pages.
// Coordinates are in the 1230 × 882 desktop captures. Phones get a simpler version.
const W = 1230, H = 882;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width:691px)');
const wait = ms => new Promise(r => setTimeout(r, ms));
const arrow = '<svg viewBox="0 0 26 30" width="22" height="25" fill="#fdfcff"><path d="M3 3 23 17 14 18 10 27Z" stroke="#131418" stroke-width="2" stroke-linejoin="round"/></svg>';

export function tour(frame, beats, {onBeat, phone} = {}) {
  if (still) return {stop(){}};
  frame.classList.add('tour-on');
  const layer = document.createElement('div');
  layer.className = 'tour-layer'; layer.setAttribute('aria-hidden','true');
  layer.innerHTML = `<span class="t-cursor">${arrow}</span>`;
  frame.append(layer);
  const cursor = layer.querySelector('.t-cursor');
  const pct = (v, d) => v * 100 / d + '%';
  let visible = false, stopped = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, {threshold:.3}).observe(frame);
  const ready = () => new Promise(r => { const t = () => (visible || stopped) ? r() : setTimeout(t, 300); t(); });

  function point(x, y) { cursor.style.left = pct(x, W); cursor.style.top = pct(y, H); }
  async function press() { cursor.classList.add('down'); await wait(150); cursor.classList.remove('down'); }

  (async () => {
    await wait(400);
    for (;;) {
      if (!wide.matches) {           // Phones: no cursor, just step through the views.
        layer.hidden = true;
        if (phone) for (const step of phone) { await ready(); if (stopped) return; step(); await wait(3400); }
        else await wait(2000);
        continue;
      }
      layer.hidden = false;
      for (const b of beats) {
        await ready(); if (stopped) return;
        if (b.at) { cursor.classList.add('show'); point(...b.at); await wait(b.travel ?? 850); }
        if (b.click) await press();
        if (b.view) onBeat?.(b.view);
        await wait(b.hold ?? 2200);
      }
      cursor.classList.remove('show'); await wait(1200);
    }
  })();
  return {stop() { stopped = true; layer.remove(); frame.classList.remove('tour-on'); }};
}
