(() => {
  'use strict';
  const $=s=>document.querySelector(s), el=$('#v3-root'), h=React.createElement;
  const pct=(v,u='%')=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+u:'—';
  const num=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('ko-KR',{maximumFractionDigits:d}):'—';
  const pick=(...x)=>x.find(v=>v!==null&&v!==undefined&&v!=='');
  window.V3CompactDate=x=>String(x||'—').replace(/^\d{4}-(\d{2})-(\d{2}) (\d\d:\d\d).*?(장중|지연)/,'$3 $4').replace(/^\d{4}-(\d{2})-(\d{2})(?: ⸱| ·| KST)?(.*)/,(_,m,d,tail)=>m+'/'+d+(tail.startsWith(' 종가')?' 종가':''));
  window.V3Labels=(d,S)=>{
    const c=window.V3Core, l=c.longshort||{}, s=d.scoreSummary?.picks||{}, f=c.scorecard?.bench||{}, credit=c.extra?.liquidity||{};
    const close=c.league?.closes?.at(-1), voteName=c.league?.name||'공개 예측';
    const scored=d.verd.filter(x=>['good','part','bad'].includes(x[0])), br=d.risk.filter(r=>r.calm);
    const g=d.gauge, hits=g.filter(x=>x[6]==='hit').length, misses=g.filter(x=>x[6]==='miss').length;
    const sectorDirection=[['롱',l.sectors?.long],['숏',l.sectors?.short],['엇갈림',l.sectors?.conflict]].filter(x=>x[1]?.length).map(([k,v])=>k+' '+v.join('·')).join(' · ');
    return {
      snapshot:c.market?.as_of_run||d.asOf||'기준 시점 미확인',shortSnapshot:String(c.market?.as_of_run||d.asOf||'—').replace(/^\d{4}-(\d{2})-(\d{2}) /,'$1/$2 '),gaugeScore:'채점 '+(hits+misses)+' · 적중 '+hits+' · 대기 '+g.filter(x=>['pend','none'].includes(x[6])).length,sectorDirection,directionAt:l.as_of||'—',directionCount:num(l.event_count),
      long:l.long??'—',short:l.short??'—',previous:Number.isFinite(l.prev?.long)?'직전 '+l.prev.long+' : '+l.prev.short+' · 기준선 50 : 50':'기준선 50 : 50',
      picksAt:c.picks_meta?.as_of||'—',riskTitle:d.risk.some(r=>r.calm!==null)?'완화 '+br.length+' / '+d.risk.filter(r=>r.calm!==null).length:'공개 관측 '+d.risk.length+'건',
      riskNote:credit.date&&Number.isFinite(credit.deposit)?'참고 · 투자자 예탁금 '+num(credit.deposit/10000,2)+'조 · '+credit.date:'자료별 기준 시점은 서로 다를 수 있습니다.',
      creditAt:credit.date||'—',flowAt:c.flow?.as_of||'—',firstDay:S.dates?.[0]||'—',lastDay:S.dates?.at(-1)||'—',
      relayAt:c.relay?.generated_at||'—',relayState:({divergent:'엇갈림',aligned:'동조'})[c.relay?.verdict]||'공개 릴레이',
      storyCount:d.stories.length,storyAt:d.storyAt||d.marketDate||'—',hitRate:s.graded?pct(s.hit/s.graded*100).replace(/^\+/,''):'—',
      hitNote:Number.isFinite(s.graded)?num(s.hit)+' / '+num(s.graded)+' · 목표 '+num(s.target)+' · 손절 '+num(s.stop):'채점 자료 미확인',
      avgReturn:pct(pick(s.avg,s.avg_return,s.avg_ret)),bench:pct(pick(s.bench,f.avg_return,f.avg_ret,s.kospi_avg)),excess:pct(pick(s.alpha,f.excess,s.excess),'%p'),
      picksScoreAt:s.period||c.scorecard?.as_of||'—',riskReward:num(pick(s.payoff,s.payoff_ratio),2),rrNote:Number.isFinite(s.win_avg)&&Number.isFinite(s.loss_avg)?'이익 '+pct(s.win_avg)+' / 손실 '+pct(s.loss_avg):'공개 성적표 기준',
      macroCount:d.macro.filter(m=>m[5]).length+' / '+d.macro.length,callCount:scored.filter(v=>v[0]==='good').length+' / '+scored.length,
      voteName,votePrice:Array.isArray(close)?close[0]+' 종가 '+num(close[1]):'기준 종가 미확인',
      voteQuestion:Array.isArray(close)?'다음 정규장 종가가 '+num(close[1])+'원보다 높을까요?':'비교할 공개 종가가 없습니다.',
      vixAt:d.risk.find(r=>r.k.startsWith('VIX'))?.at||'—',scenarioBand:d.band?'당시 콜 시나리오 목표 '+num(d.band.low)+' – '+num(d.band.high):''
    };
  };
  window.V3IndexLink=k=>k==='KOSDAQ'?'https://www.tradingview.com/symbols/KRX-KOSDAQ/':'https://www.tradingview.com/symbols/KRX-KOSPI/';
  const request=async (path,type='json',options)=>{const r=await fetch(path,options);if(!r.ok)throw Error('공개 자료 '+r.status);return r[type]();};
  const optional=p=>request(p).catch(()=>undefined);
  const legacy=()=>{if(location.hash==='#view/home')return;if(/^#(?:view|story|stock|search|detail)\//.test(location.hash))location.replace('market-detail.html'+location.hash);};
  legacy();addEventListener('hashchange',legacy);
  async function run(){
    const [core, board, search, names, desk]=await Promise.all([
      request('data/core.json'),optional('data/board.json'),optional('data/search.json'),optional('data/master.json'),
      request('v3-desk.template.html','text',{cache:'no-cache'})
    ]);
    const story=/^stories\/\d{4}-\d{2}-\d{2}$/.test(core.story_ref||'')?await optional('data/'+core.story_ref+'.json'):undefined;
    window.V3SessionReference?.render(core.meta);
    const data=V3PublicData(core,{board,search,story});
    data.tones=window.V3Tones;
    data.entityMaster=names?.master;
    const targets=(core.calendar?.future||[]).filter(x=>x.iso?.slice(0,7)===data.marketDate?.slice(0,7)).map(x=>x.call?.target).filter(Number.isFinite);
    if(targets.length && Math.max(...targets)>Math.min(...targets)) data.band={low:Math.min(...targets),high:Math.max(...targets)};
    const baseline=core.calendar?.history?.find(x=>x.iso===core.sectors?.as_of)?.chg;
    data.sectorBenchmark=Number.isFinite(baseline)?baseline:null;
    data.storyAt=story?.stories?.as_of||story?.as_of;
    window.V3Core=core;
    document.dispatchEvent(new Event('v3:context'));
    const stockMarkets=new Map();
    for(const x of (Array.isArray(search?.search_index)?search.search_index:[])){
      if(typeof x?.t!=='string') continue;
      if(!stockMarkets.has(x.t)) stockMarkets.set(x.t,new Set());
      stockMarkets.get(x.t).add(x.m);
    }
    const adaptChart = vals => {
      const idxProviders=V3PublicIndexLinks(vals.indexUrl===window.V3IndexLink('KOSDAQ')?'KOSDAQ':'KOSPI')
        .map(([name,url])=>({name,url}));
      const rows=vals.rows?.map(row=>{
        const markets=stockMarkets.get(row.code);
        const stockLinks=markets?.size===1
          ? (window.V3PublicStockLinks?.(row.code,markets.values().next().value)||[]) : [];
        return {...row,stockLinks,hasStockLinks:stockLinks.length>0};
      });
      return {...vals,rows,idxProviders,externalIndex:true,hasIndexSeries:false};
    };
    const withPublicChart = render => scope => render({
      ...adaptChart(scope), phones:scope.phones?.map(adaptChart),mountMarketChart:window.V3MountPublicMarketChart,mountIndexDirection:window.V3MountIndexDirection
    });
    const anchorAliases={today:'top',market:'idx',calendar:'public-us-calendar',more:'home-tree'};
    const locate=()=>{
      const key=location.hash.slice(1);
      if(key==='search'){const trigger=el.querySelector('.radar-search');if(!el.querySelector('[role=dialog][aria-label=검색]'))trigger?.click();return;}
      const target=document.getElementById(anchorAliases[key]||key);
      if(target)target.scrollIntoView({block:'start'});
    };
    const template=withPublicChart(V3Template(desk));
    const page=h(V3Desk,{data,template});
    const ready=new MutationObserver(()=>{
      if(!el.querySelector('#top'))return;
      ready.disconnect();requestAnimationFrame(locate);
    });
    ready.observe(el,{childList:true,subtree:true});
    if(ReactDOM.createRoot) ReactDOM.createRoot(el).render(page);else ReactDOM.render(page,el);
    addEventListener('hashchange',locate);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
  run().catch(err=>{console.error(err); const p=document.createElement('p');p.className='v3-status';p.setAttribute('role','alert');p.textContent='공개 시장 자료를 읽지 못했습니다. 잠시 후 새로고침해 주세요.';el.replaceChildren(p);});
})();
