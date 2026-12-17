
export const profiles = [
  {
    id: 'bizyugo', name: 'Bizyugo', handle: 'bizyugo', avatar: 'bizyugo.png',
    group: 'Hyperliquid', mark: 'hyperliquid.webp',
    activity: 'Arkham lists @bizyugo among the largest holders of HyperLink’s hlHYPE.',
    identity: 'Arkham attributes the holding to @bizyugo across its labelled wallets. This is evidence of HYPE exposure through a liquid staking token.',
    sources: [
      ['Arkham profile', 'https://arkm.com/explorer/entity/biyzugo'],
      ['hlHYPE holders', 'https://arkm.com/explorer/token/hyperlink-hlhype']
    ],
    results: {
      exposure: ['Matches', 'The indexed hlHYPE balance gives this profile exposure to HYPE.'],
      active: ['Needs fills', 'A holding establishes exposure. This example still needs a dated fill to qualify as an active trader.'],
      crossover: ['Needs evidence', 'This snapshot has no Solana activity linked to the profile.']
    }
  },
  {
    id: 'nmtd', name: 'NMTD', handle: 'NMTD8', handleStatus: 'Public account with the same name', avatar: 'nmtd.jpg',
    group: 'Hyperliquid', mark: 'hyperliquid.webp',
    activity: 'Closed a SOL long on Hyperliquid on Dec 9, 2026.',
    identity: 'NMTD is the public Hyperliquid leaderboard alias for this address. The fill was checked against Hyperliquid’s API. The X profile uses the same public alias.',
    sources: [
      ['Leaderboard profile', 'https://senpi.ai/traders/0xf517639a8872e756ac98d3c65507d2ebc25cc032'],
      ['SOL fill', 'https://app.hyperliquid.xyz/explorer/tx/0x1887194e2568374e1a00044a9b68410205990033c06b5620bc4fc4a0e46c1138']
    ],
    results: {
      exposure: ['Needs evidence', 'The selected SOL fill establishes SOL activity. Review HYPE positions or fills for this goal.'],
      active: ['Matches', 'The Hyperliquid API returned a SOL perp fill in the 30-day window.'],
      crossover: ['Review', 'SOL perps show interest in the asset. To link this trader to a Solana wallet, check an independent identity source.']
    }
  },
  {
    id: 'kirby', name: 'Kirby', handle: 'kirbyongeo', avatar: 'kirby.webp',
    group: 'HypurrCollective', mark: 'hyperliquid.webp',
    activity: 'One HYPE/USDC spot order with two fills on Dec 7, 2026.',
    identity: 'HypurrCollective names Kirby as a co-founder and links the X account. The ENS record resolves to the address behind the order.',
    sources: [
      ['HypurrCollective', 'https://www.hypurr.co/about'],
      ['Arkham profile', 'https://arkm.com/explorer/entity/kirbyongeo'],
      ['ENS record', 'https://app.ens.domains/kirbyongeo.eth'],
      ['Spot fill', 'https://app.hyperliquid.xyz/explorer/tx/0xe6e6591eda098211e860044a7046d60207ca0004750ca0e38aaf0471990d5bfc']
    ],
    results: {
      exposure: ['Matches', 'The decoded market is HYPE/USDC, so the two spot fills count for HYPE.'],
      active: ['Matches', 'The spot order filled inside the 30-day window.'],
      crossover: ['Needs evidence', 'The cited Hyperliquid trade establishes activity on that venue. A Solana account requires its own evidence.']
    }
  },
  {
    id: 'carlisle', name: 'Carlisle.eth', initials: 'CE',
    group: 'Ethereum', mark: 'eth.png',
    activity: 'The ENS-linked address made an Ethereum repayment on Dec 9, 2026.',
    identity: 'The public ENS name resolves to the address that submitted the repayment. The Hyperliquid lookup for this address returned a spot dust conversion during the snapshot window.',
    sources: [
      ['ENS record', 'https://app.ens.domains/carlisle.eth'],
      ['Repayment receipt', 'https://eth.blockscout.com/tx/0xc189aa4985a93521601b872abb6dafb7abb3417657c218a516157481797e379e'],
      ['Hyperliquid wallet', 'https://app.hyperliquid.xyz/explorer/address/0xd791427e372186e90637caf1d6d6afb054beec7a']
    ],
    results: {
      exposure: ['Needs evidence', 'This repayment establishes Ethereum activity. HYPE exposure needs a separate balance or fill.'],
      active: ['Needs fills', 'The Hyperliquid result was a dust conversion, which this example excludes from active trading.'],
      crossover: ['Needs evidence', 'The sources for this profile cover an Ethereum address.']
    }
  },
  {
    id: 'cupseyy', name: 'Cupseyy', handle: 'Cupseyy', avatar: 'cupseyy.png',
    group: 'Solana', mark: 'sol.png',
    activity: 'Arkham links this Solana address and a Pump.fun username to @Cupseyy.',
    identity: 'The address is publicly labelled “cupseyyyyy” on Pump.fun. Use the source link to see the Solana wallet and its token activity.',
    sources: [
      ['Arkham wallet', 'https://arkm.com/explorer/address/2fg5QD1eD7rzNNCsvnhmXFm5hqNgwTTG8p7kQ6f3rx6f'],
      ['Solana explorer', 'https://solscan.io/account/2fg5QD1eD7rzNNCsvnhmXFm5hqNgwTTG8p7kQ6f3rx6f']
    ],
    results: {
      exposure: ['Needs evidence', 'The selected Solana account establishes activity on Solana. This snapshot has no linked HYPE position.'],
      active: ['Unknown', 'Hyperliquid fills require a linked 0x account.'],
      crossover: ['Review', 'The public Solana wallet is a starting point for research. Check for a linked Hyperliquid wallet before calling this person new.']
    }
  },
  {
    id: 'unipcs', name: 'Bonk Guy', handle: 'theunipcs', avatar: 'unipcs.png',
    group: 'Solana', mark: 'sol.png',
    activity: 'Arkham links this Solana wallet and a Pump.fun username to @theunipcs.',
    identity: 'The address is labelled “franticmanta252” on Pump.fun. Arkham indexed a transfer on Dec 14, 2026.',
    sources: [
      ['Arkham wallet', 'https://arkm.com/explorer/address/5M8ACGKEXG1ojKDTMH3sMqhTihTgHYMSsZc6W8i7QW3Y'],
      ['Solana explorer', 'https://solscan.io/account/5M8ACGKEXG1ojKDTMH3sMqhTihTgHYMSsZc6W8i7QW3Y']
    ],
    results: {
      exposure: ['Needs evidence', 'The selected Solana account gives us an activity trail. Confirm HYPE exposure with its own source.'],
      active: ['Unknown', 'This example has no Hyperliquid fill history linked to the selected Solana address.'],
      crossover: ['Review', 'The recently active Solana wallet is a lead to review against Hyperliquid activity.']
    }
  }
];

const questions = {
  exposure: 'Who has evidence of HYPE exposure?',
  active: 'Who traded on Hyperliquid in the last 30 days?',
  crossover: 'Who could we review for Solana crossover?'
};
// This view runs in both the installed workspace and the public article.
export function mountExample(tour, { profile, hyperliquidOnly = false, initialGoal = 'exposure', connection = false, onBack } = {}) {
  tour.innerHTML = `
  <div class="tour-top">
    <h2 id="public-profile-title">A Hyperliquid example</h2>
    <button class="tour-action" type="button" data-try>Try a wallet connection →</button>
  </div>
  <div data-prospects>
  <div class="tour-grid">
    <div class="tour-list" role="group" aria-label="Public profiles">
    </div>
    <div class="tour-card">
      <h3 id="tour-name"></h3>
      <p class="tour-caption-inline" id="tour-detail"></p>
      <p id="tour-activity"></p>
      <div class="tour-switch" role="group" aria-label="Hyperliquid goals">
        <button type="button" data-goal-choice="exposure" aria-pressed="true">HYPE exposure</button>
        <button type="button" data-goal-choice="active" aria-pressed="false">Active traders</button>
        <button type="button" data-goal-choice="crossover" aria-pressed="false">Solana crossover</button>
      </div>
      <div role="status">
        <p id="tour-question"></p>
        <span id="tour-status" data-match="true"></span>
        <p id="tour-reason"></p>
      </div>
      <details class="tour-evidence">
        <summary>Open the evidence</summary>
        <p id="tour-identity"></p>
        <div id="tour-links"></div>
      </details>
    </div>
  </div>
    <p class="tour-caption">Choose a profile and a goal to see why they match. Public sources from December 15, 2026.</p>
  </div>
  <div data-example hidden>
    <div data-alert role="status"></div>
    <div class="tour-grid">
      <div class="tour-wallet">
        <span class="tour-kicker">New users · 1</span>
        <h3>0x71c4…a93e</h3>
        <p class="tour-caption-inline">Sample wallet</p>
        <label>Stage<select data-stage-choice><option>Prospect</option><option>Contacted</option><option>Replied</option><option>Customer</option></select></label>
        <label>Assigned to<select data-owner-choice><option>Unassigned</option><option>Alex</option><option>Sam</option></select></label>
      </div>
      <div class="tour-card">
        <h3 tabindex="-1" data-activity-title>Wallet activity</h3>
        <div data-timeline></div>
        <div class="tour-switch">
          <button type="button" data-trade>Simulate first trade</button>
          <button type="button" data-return>Reconnect wallet</button>
        </div>
        <p class="tour-caption-inline" role="status" data-outcome></p>
      </div>
    </div>
    <p class="tour-caption">Simulated events and assignments stay in this example. No wallet or sign-in needed.</p>
  </div>`;
  setupConnection(tour);
  if (onBack) {
    const button = tour.querySelector('[data-try]');
    if (connection) button.click();
    button.textContent = '← Back';
    button.onclick = onBack;
    tour.querySelector('.tour-top h2').textContent = connection ? 'New users' : 'Profile activity';
  }
  const list = tour.querySelector('.tour-list');
  const goals = [...tour.querySelectorAll('[data-goal-choice]')];
  let selected = profiles.find(p => p.id === profile) || profiles[0];
  let goal = initialGoal;

  function image(file, className) {
    const img = document.createElement('img');
    img.src = file;
    img.className = className;
    img.alt = '';
    return img;
  }
  const shown = hyperliquidOnly ? profiles.filter(p => ['kirby','nmtd','bizyugo'].includes(p.id)) : profiles;
  if (hyperliquidOnly) {
    tour.querySelector('[data-try]').hidden = true;
    tour.querySelector('[data-goal-choice="crossover"]').hidden = true;
    tour.querySelector('.tour-top h2').textContent = 'Hyperliquid · Public profiles';
    tour.querySelector('.tour-caption').textContent = 'Public records collected 15 Dec 2026. Open the evidence for sources.';
  }
  const people = shown.map(profile => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tour-person';
    button.dataset.profile = profile.id;
    const photo = profile.avatar ? image('profiles/' + profile.avatar, 'tour-avatar') : document.createElement('span');
    if (!profile.avatar) {
      photo.className = 'tour-avatar tour-initials';
      photo.textContent = profile.initials;
      photo.setAttribute('aria-hidden', 'true');
    }
    const text = document.createElement('span');
    const name = document.createElement('b');
    name.textContent = profile.name;
    const group = document.createElement('span');
    group.className = 'tour-venue';
    group.textContent = profile.group;
    text.append(name, group);
    button.append(photo, text);
    button.addEventListener('click', () => {
      selected = profile;
      render();
    });
    return button;
  });
  list.replaceChildren(...people);

  function sourceLink(label, url) {
    const link = document.createElement('a');
    link.textContent = label + ' ↗';
    link.href = url;
    return link;
  }
  function render() {
    const [status, reason] = selected.results[goal];
    for (const button of people) button.setAttribute('aria-pressed', String(button.dataset.profile === selected.id));
    for (const button of goals) button.setAttribute('aria-pressed', String(button.dataset.goalChoice === goal));
    tour.querySelector('#tour-name').textContent = selected.name;
    const detail = tour.querySelector('#tour-detail');
    detail.replaceChildren(selected.handle ? sourceLink('@' + selected.handle, 'https://x.com/' + selected.handle) : selected.group);
    if (selected.handleStatus) detail.append(' · ' + selected.handleStatus);
    tour.querySelector('#tour-activity').replaceChildren(image('logos/' + selected.mark, 'tour-logo'), selected.activity);
    tour.querySelector('#tour-question').textContent = questions[goal];
    const badge = tour.querySelector('#tour-status');
    badge.textContent = status;
    badge.dataset.match = String(status === 'Matches');
    tour.querySelector('#tour-reason').textContent = reason;
    tour.querySelector('#tour-identity').textContent = selected.identity;
    tour.querySelector('#tour-links').replaceChildren(...selected.sources.map(([label, url]) => sourceLink(label, url)));
  }
  for (const button of goals) button.addEventListener('click', () => {
    goal = button.dataset.goalChoice;
    render();
  });
  render();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

// Incoming values include user-defined event types and venues. Render as plain text.
export function renderActivity(container, events) {
  const list = element('ol', '', 'oslo-activity');
  for (const e of events) {
    const item = element('li', '');
    const kind = e.kind.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
    const value = e.usd == null || e.kind === 'wallet_connected' ? '' :
      Number(e.usd).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
    const date = e.relativeTime || new Date(e.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    item.append(element('b', [kind, e.asset, value].filter(Boolean).join(' · ')),
      element('span', [e.venue, date, e.source].filter(Boolean).join(' · ')));
    list.append(item);
  }
  container.replaceChildren(list);
}

export function renderNotice(container, title, detail, action, onOpen, onDismiss) {
  const bar = element('div', '', 'oslo-notice');
  const text = element('div', '');
  text.append(element('b', title), element('span', detail));
  bar.append(text);
  function button(label, callback) {
    const btn = element('button', label);
    btn.type = 'button';
    btn.onclick = callback;
    bar.append(btn);
    return btn;
  }
  if (onOpen) button(action, onOpen);
  if (onDismiss) button('×', onDismiss).setAttribute('aria-label', 'Dismiss notification');
  container.replaceChildren(bar);
}

function setupConnection(tour) {
  const get = selector => tour.querySelector(selector);
  const example = get('[data-example]');
  const tryButton = get('[data-try]');
  const outcome = get('[data-outcome]');
  const events = [
    { kind: 'wallet_connected', venue: 'Hyperliquid', relativeTime: 'Just now', source: 'App event' },
    { kind: 'deposit', venue: 'Aave', asset: 'USDC', usd: 2400, relativeTime: '2 days ago', source: 'Onchain' },
    { kind: 'swap', venue: 'Uniswap', asset: 'ETH', usd: 860, relativeTime: '6 days ago', source: 'Onchain' }
  ];
  const timeline = () => renderActivity(get('[data-timeline]'), events);
  const alert = get('[data-alert]');
  timeline();
  tryButton.onclick = () => {
    example.hidden = !example.hidden;
    get('[data-prospects]').hidden = !example.hidden;
    tryButton.textContent = example.hidden ? 'Try a wallet connection →' : '← Find users';
    if (!example.hidden && !alert.childElementCount) {
      renderNotice(alert, 'New wallet connected', '0x71c4…a93e · Hyperliquid · Simulation');
      outcome.textContent = 'Oslo saved this wallet in New users. Assign a teammate or try another event.';
    }
  };
  function record(kind) {
    events.filter(e => e.relativeTime === 'Just now').forEach(e => { e.relativeTime = 'Moments ago'; });
    const trade = kind === 'trade';
    events.unshift({kind, venue: 'Hyperliquid', relativeTime: 'Just now',
      ...(trade ? { asset: 'HYPE', usd: 500, source: 'Onchain' } : { source: 'App event' }) });
    timeline();
    get(trade ? '[data-trade]' : '[data-return]').disabled = true;
    renderNotice(alert, trade ? 'First trade recorded' : 'Returning wallet', '0x71c4…a93e · Hyperliquid · Simulation');
    outcome.textContent = trade ? 'The trade appears on the same wallet. Its stage and teammate stay as you set them.' :
      'Oslo recognized this wallet. One record, no second new-user alert.';
  }
  get('[data-trade]').onclick = () => record('trade');
  get('[data-return]').onclick = () => record('wallet_connected');
  example.onchange = () => {
    outcome.textContent = 'Saved in this example · ' + get('[data-stage-choice]').value + ' · ' + get('[data-owner-choice]').value;
  };
}
