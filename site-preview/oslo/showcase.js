(() => {
  const $ = s => document.querySelector(s);
  const img = (id,alt='') => `<img class="badge-logo ${id}" src="logos/${id}.${['eth','sol','btc'].includes(id)?'png':'webp'}" alt="${alt}" title="${alt}">`;
  const rank = r => r ? '#'+r : 'Excluded';
  let product = 'hyperliquid', goal = 0, open = null;
  function draw() {
    const examples = window.osloExamples[product], current = examples[goal], other = examples[1-goal];
    const hero = current.rows.find(w=>w.featured);
    document.querySelectorAll('[data-product]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.product===product));
    document.querySelectorAll('[data-g]').forEach((b,i)=>{
      b.textContent=examples[i].name;
      b.setAttribute('aria-pressed',i===goal);
    });
    $('#mo-q').textContent=current.question;
    $('#mo-list').innerHTML=current.rows.map((w,i)=>`<button class="mo-row ${w.featured?'hl':''}" data-i="${i}" aria-expanded="${open===i}" aria-controls="mo-card">
      ${img(w.logo)}<span><b>${w.name}</b><small>${w.reason}</small></span><span class="mo-fit">${w.score??'—'}</span>
      <span class="mo-rank ${!w.rank?'excluded':''}">${rank(w.rank)}</span><span class="arr">${open===i?'−':'›'}</span></button>`).join('');
    const card=$('#mo-card'), row=current.rows[open];
    card.hidden=!row;
    if (row) card.innerHTML=`<b>${row.name} · ${rank(row.rank)}${row.rank?' of '+current.eligible:''}</b><ul>${row.detail.map(r=>'<li>'+r+'</li>').join('')}</ul><div>${current.rule}.</div>`;
    $('#mo-next').innerHTML=`<span>${img(hero.logo)} <b>${hero.name}</b> <span>${rank(hero.rank)} → ${rank(hero.other)}</span></span><strong>Switch to ${other.name.toLowerCase()} →</strong>`;
  }
  function select(i){goal=i;open=null;draw()}
  document.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>{product=b.dataset.product;select(0)});
  document.querySelectorAll('[data-g]').forEach((b,i)=>b.onclick=()=>select(i));
  $('#mo-next').onclick=()=>select(1-goal);
  $('#mo-list').onclick=e=>{
    const button=e.target.closest('[data-i]'); if(!button)return;
    const i=Number(button.dataset.i);open=open===i?null:i;draw();
    $('button[data-i="'+i+'"]').focus({preventScroll:true});
  };
  draw();
  document.querySelectorAll('[data-copy]').forEach(b=>{
    const label=b.textContent;
    b.onclick=async()=>{
      const text=$('#'+b.dataset.copy).textContent;
      try{
        await navigator.clipboard.writeText(text);
        b.textContent='Copied ✓';
        setTimeout(()=>b.textContent=label,1700);
      } catch {
        const range=document.createRange();range.selectNodeContents($('#'+b.dataset.copy));
        window.getSelection().removeAllRanges();window.getSelection().addRange(range);
        $('#start').scrollIntoView();b.textContent='Select and copy below';
      }
    }
  });
  const sources = [
    ['hyperliquid','Hyperliquid','Check fills for addresses you provide. Review the dates, first and last observed fills and 30-day volume. An unchecked address stays unknown.'],
    ['eth','Ethereum','Look up native ETH balances and ENS names through Blockscout. Explore the largest accounts and review flagged contracts and exchanges.'],
    ['sol','Solana','Read SOL balances and flag program-owned accounts. Largest-account discovery depends on the RPC provider.'],
    ['btc','Bitcoin','Check native BTC balances and confirmed transaction counts for supplied addresses using mempool.space. Each address stays separate.'],
    ['defillama','DefiLlama','Compare protocols by TVL and category in a dated snapshot. Use each protocol’s events to find its active wallets.'],
    ['arkham','Arkham','Review entity labels with your own API access. Labels remain unverified until a person checks them.']
  ];
  $('.source-strip').innerHTML=sources.map(([id,name],i)=>`<button data-provider="${i}">${img(id)}${name}</button>`).join('');
  const selectSource=i=>{
    document.querySelectorAll('[data-provider]').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    $('.source-explain').textContent=sources[i][2];
  };
  document.querySelectorAll('[data-provider]').forEach((b,i)=>b.onclick=()=>selectSource(i));
  selectSource(0);
  $('.ten').innerHTML='<span>10 example protocols · 5 wallets each</span><div>'+['Aave','Uniswap','Lido','GMX','Pendle','Ethena','Jupiter','Raydium','Kamino','Drift'].map(n=>img(n.toLowerCase(),n)).join('')+'</div>';
})();
