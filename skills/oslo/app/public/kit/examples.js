// Example scenarios. Each product specifies an action, a unit and its own event series.
// Hyperliquid matches the guide's operator workspace: public market numbers from 17 Dec 2026,
// a simulated audience and the same simulated team shortlist. OKX and North are fictional.
export const examples = {
  hyperliquid: {
    name: 'Hyperliquid', product: 'Perpetuals', channel: 'Trades', action: 'trade',
    metric: 'Trade volume', assets: ['BTC-PERP', 'ETH-PERP', 'HYPE-PERP'],
    goal: 'Review large first trades before assigning an owner.',
    prompt: 'Show me first BTC perpetual fills above $100,000 on Hyperliquid. Check prior fills for each wallet before marking it new. Show the fill ID and time, flag incomplete history and test that replaying the fill creates no second alert.',
    rotation: [5,2,4,3,1,2,5], group: 'BTC traders', amounts: [200000, 82000, 45000, 36000, 12800, 5600],
    label: 'Simulated audience', setupDone: 4, badges: {feed: '183k', contacts: '2.05M'},
    snapshot: {at: '17 Dec 2026, 00:49 UTC', metrics: [['24h perp volume', '$6.0B'], ['Open interest', '$5.8B'], ['Active trader wallets', '183,000']]},
    // Same team shortlist as the app's demo workspace: name, stage, owner, trade sizes.
    team: [
      ['Orbit Desk','converted','Nia',[1840000,650000,285000]], ['Vega North','converted','You',[849000]],
      ['Nova Loop','converted','Remy',[326000,120000,91000]], ['Echo Bay','in_talks','Nia',[]],
      ['Lyra Delta','converted','',[200000]], ['Kite Desk','converted','You',[84000,65000,32000]],
      ['June Tide','replied','Remy',[]], ['Iris West','contacted','You',[]], ['Cloud Vault','prospect','',[]],
      ['Delta Finch','prospect','',[]], ['Moss Ridge','converted','',[24600]], ['Pico Point','prospect','',[]]
    ]
  },
  exchange: {
    name: 'OKX', product: 'Spot', channel: 'Swaps', action: 'swap',
    metric: 'Swap volume', assets: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'],
    goal: 'See which accounts make a second swap.',
    prompt: 'Measure how many OKX spot accounts swap again within seven days. Use an approved account export, exclude reversals and show the eligible cohort alongside the repeat count. Verify one account against its original order IDs.',
    rotation: [1,3,5,1,2,4,3,5], group: 'BTC swappers', amounts: [36000, 24500, 14000, 4000, 2700, 850]
  },
  lending: {
    name: 'North', product: 'Lending', channel: 'Borrows', action: 'borrow',
    metric: 'Borrowed', assets: ['USDC', 'ETH', 'USDT'],
    goal: 'Review borrowers who opened a second loan.',
    prompt: 'Build a review list for North borrowers who opened a second USDC loan in the past month. Separate new loans from interest accrual and repayments. Check two distinct loan IDs per borrower and flag any missing history.',
    rotation: [3,2,1,2,5,3,4,4,2], group: 'USDC borrowers', amounts: [65000, 25000, 9000, 4300, 1700, 200]
  }
};

export const people = [
  ['Lyra Delta', 'prospect', ''],
  ['Orbit Desk', 'in_talks', 'Nia'],
  ['Kite Labs', 'contacted', 'Sam'],
  ['Vega North', 'converted', 'Nia'],
  ['Nova Loop', 'replied', 'Remy'],
  ['June Tide', 'prospect', '']
].map(([name, stage, owner], index) => ({
  key: 'example-' + index, name, stage, owner, wallet: 'Demo account ' + (index + 1)
}));

const ago = hours => hours < 24 ? Math.max(1, Math.round(hours)) + 'h ago' : hours < 48 ? 'Yesterday' : Math.floor(hours / 24) + ' days ago';

export function peopleFor(product) {
  if (!product.team) return people;
  return product.team.map(([name, stage, owner], i) => {
    const wallet = '0x' + ('facade' + (i + 1).toString(16)).repeat(6).slice(0, 40);
    return {key: 'team-' + i, name, stage, owner, wallet: wallet.slice(0, 10) + '…' + wallet.slice(-4)};
  });
}

export function sampleEvents(product) {
  if (product.team) {
    const team = peopleFor(product), events = [];
    product.team.forEach(([, , , amounts], i) => amounts.forEach((usd, j) => {
      const hours = (i === 5 ? 900 : i * 3 + 0.25) + j * 56;
      const asset = i === 4 ? 'BTC-PERP' : i === 2 && j === 1 ? 'GOLD-PERP' : ['HYPE','BTC','ETH','SOL'][i % 4] + '-PERP';
      events.push({person: team[i], asset, kind: product.action, day: Math.floor(hours / 24), usd, venue: product.name,
        first: i === 4, relativeTime: ago(hours), hours});
    }));
    return events.sort((a, b) => a.hours - b.hours);
  }
  const events = [];
  for (let day = 0; day < 30; day++) {
    const index = day === 0 ? 0 : product.rotation[(day - 1) % product.rotation.length];
    events.push({
      person: people[index], asset: product.assets[index % 3], kind: product.action,
      day, usd: product.amounts[index], venue: product.name, first: day === 0,
      relativeTime: day === 0 ? '4h ago' : day === 1 ? 'Yesterday' : day + ' days ago'
    });
  }
  return events;
}
