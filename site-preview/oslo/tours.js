// Operator workspace: a cursor clicks through Contacts, Vaults, Reports and Competitor fees.
import { tour } from './tour.js';

const frame = document.getElementById('operator-shot');
const img = frame.querySelector('img');
const buttons = [...document.querySelectorAll('[data-workspace]')];
for (const v of ['vaults','markets','fees']) new Image().src = 'shots/' + v + '.png';
function select(view) {
  const b = buttons.find(x => x.dataset.workspace === view); if (!b) return;
  img.classList.add('swap'); b.click(); setTimeout(() => img.classList.remove('swap'), 260);
}
const op = tour(frame, [
  {view:'traders', hold:2200},
  {at:[420,240], click:true, view:'vaults', hold:2600},
  {at:[50,676], click:true, view:'markets', hold:2600},
  {at:[94,446], click:true, view:'fees', hold:2600},
  {at:[55,599], click:true, view:'traders', hold:700}
], {onBeat:select, phone:['traders','vaults','markets','fees'].map(v => () => select(v))});
// A visitor who picks a view takes over.
buttons.forEach(b => b.addEventListener('click', e => { if (e.isTrusted) op.stop(); }));
