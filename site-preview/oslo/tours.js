// Wires the screenshot tours on the guide page.
import { tour } from './tour.js';

// Operator workspace: the cursor walks Contacts, Vaults, Reports and Competitor fees.
const opFrame = document.getElementById('operator-shot');
const opImg = opFrame.querySelector('img');
const buttons = [...document.querySelectorAll('[data-workspace]')];
for (const v of ['vaults','markets','fees']) new Image().src = 'shots/' + v + '.png';
function select(view) {
  const b = buttons.find(x => x.dataset.workspace === view); if (!b) return;
  opImg.classList.add('swap'); b.click(); setTimeout(() => opImg.classList.remove('swap'), 260);
}
const op = tour(opFrame, [
  {view:'traders', ring:[286,384,900,64], note:'NMTD opened a $154k BTC long today. Public leaderboard data.', hold:2800},
  {at:[420,240], click:true, view:'vaults', ring:[630,388,180,48], note:'A wallet runs Growi HF. Oslo saves the leader’s wallet, not the vault’s.', hold:2800},
  {at:[50,676], click:true, view:'markets', ring:[278,128,888,90], note:'Volume and open interest for the whole exchange, from the Hyperliquid API.', hold:2800},
  {at:[94,446], click:true, view:'fees', ring:[278,310,888,48], note:'What a $200k BTC trade costs here. Other venues wait for real quotes.', hold:2800},
  {at:[55,599], click:true, view:'traders', hold:700}
], {onBeat:select, phone:['traders','vaults','markets','fees'].map(v => () => select(v))});
// A visitor who picks a view takes over.
buttons.forEach(b => b.addEventListener('click', e => { if (e.isTrusted) op.stop(); }));

// Setup guide: the cursor walks the steps.
const guide = document.getElementById('guide-shot');
if (guide) tour(guide, [
  {at:[640,128], ring:[276,96,926,42], note:'4 of 6 steps done. Each one ticks off when Oslo sees it working.'},
  {at:[650,474], ring:[333,456,768,34], note:'Pick up to three things that matter. Outreach ranks contacts by them.'},
  {at:[650,630], ring:[333,612,645,34], note:'Saved groups. Pin any of them to the sidebar as a channel.'},
  {at:[440,777], click:true, ring:[333,700,680,96], note:'Stages and owners. Your agent changes them for you.'},
  {at:[150,134], ring:[12,115,224,36], note:'Come back any time and pick up where you left off.'}
]);
