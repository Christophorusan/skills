const sources = {
  evm: 'eth', ethereum: 'eth', bitcoin: 'btc', solana: 'sol', hype: 'hyperliquid',
  top_hype: 'hyperliquid', eth_holders: 'eth', sol_holders: 'sol', btc_holders: 'btc', fills: 'hyperliquid',
  'binance staked eth': 'beth', 'ssv.network': 'ssv', 'ssv network': 'ssv'
};
const icons = new Set('aave uniswap lido gmx ethena pendle raydium jupiter kamino drift hyperliquid defillama arkham nansen morpho layerzero ssv wbtc beth sky eth btc sol'.split(' '));
export function mark(name, size = 24) {
  const key = String(name || '').toLowerCase();
  const id = Object.hasOwn(sources,key) ? sources[key] : key.split(/[\s-]/)[0];
  if (icons.has(id)) {
    const ext = ['eth','btc','sol','nansen'].includes(id) ? 'png' : 'webp';
    return `<img class="mark ${id}" width="${size}" height="${size}" src="logos/${id}.${ext}" alt="">`;
  }
  const paths = {
    'events-csv': 'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8 M12 12v4',
    'example-lend': 'M2 9l10-6 10 6H2 M5 12v6 M12 12v6 M19 12v6 M2 21h20',
    plugs: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0Z M12 17v4',
    all: 'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z'
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${paths[key] || paths.all}"/></svg>`;
}
export const walletMark = x => x.protocol || (x.groups?.includes('top_hype') ? 'hyperliquid' : x.chain);
