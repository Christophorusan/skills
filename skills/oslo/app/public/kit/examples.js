// Fictional scenarios. Each product specifies an action, a unit and its own event series.
export const examples = {
  hyperliquid: {
    name: 'Hyperliquid', product: 'Perpetuals', channel: 'Trades', action: 'trade',
    metric: 'Trade volume', assets: ['BTC-PERP', 'ETH-PERP', 'HYPE-PERP'],
    goal: 'Review large first trades before assigning an owner.',
    prompt: 'Show me first BTC perpetual fills above $100,000 on Hyperliquid. Check prior fills for each wallet before marking it new. Show the fill ID and time, flag incomplete history and test that replaying the fill creates no second alert.',
    rotation: [5,2,4,3,1,2,5], group: 'BTC traders', amounts: [200000, 82000, 45000, 36000, 12800, 5600]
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

export function sampleEvents(product) {
  const events = [];
  for (let day = 0; day < 30; day++) {
    const index = day === 0 ? 0 : product.rotation[(day - 1) % product.rotation.length];
    events.push({
      person: people[index], asset: product.assets[index % 3], kind: product.action,
      day, usd: product.amounts[index], venue: product.name,
      relativeTime: day === 0 ? '4h ago' : day === 1 ? 'Yesterday' : day + ' days ago'
    });
  }
  return events;
}
