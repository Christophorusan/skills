// The opening example as a looping demo: a cursor assigns an owner and moves a stage,
// then a reply arrives on its own. Nothing here is clickable; it's a picture that moves.
const demo = document.getElementById('demo');
const desk = demo.querySelector('.desk');
const STAGES = {Prospect:'#cec4ff', Contacted:'#89baff', Replied:'#f5f5f8', 'In talks':'#ff9a5c', Activated:'#83e8be'};
const OWNERS = [['Nia','#cec4ff'],['Remy','#99ccff'],['You','#ffde85']];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

demo.classList.remove('rehearse');
demo.classList.add('live');

// Build the parts the story needs.
const slot = demo.querySelector('.owner-slot');
const owner = el('span','ctl'); slot.append(owner);
const ownerLine = demo.querySelector('.owner-line');
const borsaStage = el('span','stage');
ownerLine.firstElementChild.replaceWith(borsaStage);
slot.insertAdjacentHTML('afterbegin','<small class="lbl">Owner</small>');
const rows = desk.querySelectorAll(':scope>.person');
const nmtdStage = el('span','stage'), kirbyStage = el('span','stage');
rows[0].querySelector('.activity').before(nmtdStage);
rows[1].querySelector('.activity').before(kirbyStage);
const log = el('div','log'); demo.append(log);
const menu = el('div','live-menu'); menu.hidden = true; demo.append(menu);
const cursor = demo.querySelector('.pointer'); demo.append(cursor);
cursor.classList.add('cursor');

function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
function setStage(node, s) { node.textContent = s; node.style.setProperty('--c', STAGES[s]); }
function setOwner(name) {
  const o = OWNERS.find(x => x[0] === name);
  owner.innerHTML = o ? `<span class="avatar" style="background:${o[1]}">${name[0]}</span>${name}` : '<span class="none">Unassigned</span>';
}
let hide; function say(html) { clearTimeout(hide); log.innerHTML = html; log.classList.add('on'); hide = setTimeout(() => log.classList.remove('on'), 2600); }
function flash(node) { node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop'); }

// Positions are measured, so the cursor lands on the right thing at any width.
function at(node, dx = .5, dy = .55) {
  const d = demo.getBoundingClientRect(), r = node.getBoundingClientRect();
  return [r.left - d.left + r.width * dx, r.top - d.top + r.height * dy];
}
function moveTo(node, dx, dy) { const [x, y] = at(node, dx, dy); cursor.style.transform = `translate(${x}px,${y}px)`; }
function openMenu(anchor, items, checked) {
  menu.innerHTML = items.map(([label, c, avatar]) =>
    `<div data-v="${label}"${label === checked ? ' class="on"' : ''}>${avatar ? `<span class="avatar" style="background:${c}">${label[0]}</span>` : `<span class="dot" style="--c:${c}"></span>`}${label}</div>`).join('');
  menu.hidden = false;
  const d = demo.getBoundingClientRect(), r = anchor.getBoundingClientRect();
  menu.style.top = (r.bottom - d.top + 6) + 'px';
  menu.style.left = Math.max(8, r.right - d.left - menu.offsetWidth) + 'px';
}
const item = v => menu.querySelector(`[data-v="${v}"]`);

function reset() {
  setOwner(null); setStage(borsaStage,'Prospect'); setStage(nmtdStage,'Contacted'); setStage(kirbyStage,'Activated');
  menu.hidden = true; log.classList.remove('on');
}
function finalState() {
  setOwner('Nia'); setStage(borsaStage,'Contacted'); setStage(nmtdStage,'Replied'); setStage(kirbyStage,'Activated');
  menu.hidden = true; log.innerHTML = '<b>NMTD</b> replied. Flagged for Nia.'; log.classList.add('on');
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const press = async () => { cursor.classList.add('down'); await wait(140); cursor.classList.remove('down'); };
let visible = false;
const until = () => new Promise(r => { const t = () => visible ? r() : setTimeout(t, 300); t(); });

async function loop() {
  for (;;) {
    reset(); cursor.classList.remove('show');
    moveTo(desk, .2, 1.05);
    await until(); await wait(1200);
    cursor.classList.add('show');
    moveTo(owner, .4); await wait(900); await press();
    openMenu(owner, OWNERS.map(([n, c]) => [n, c, true])); await wait(500);
    moveTo(item('Nia'), .3); await wait(700); await press();
    menu.hidden = true; setOwner('Nia'); flash(owner); say('<b>Nia</b> owns the follow-up with Borsa. No message was sent.');
    await wait(1400);
    moveTo(borsaStage); await wait(900); await press();
    openMenu(borsaStage, Object.entries(STAGES), 'Prospect'); await wait(500);
    moveTo(item('Contacted'), .3); await wait(700); await press();
    menu.hidden = true; setStage(borsaStage,'Contacted'); flash(borsaStage); say('<b>Borsa</b> moved from Prospect to <b>Contacted</b>.');
    await wait(900);
    moveTo(desk, .15, 1.1); cursor.classList.remove('show'); await wait(1300);
    setStage(nmtdStage,'Replied'); flash(nmtdStage); say('<b>NMTD</b> replied. Flagged for Nia.');
    await wait(3600);
  }
}

new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, {threshold:.35}).observe(demo);
if (still) finalState(); else loop();
