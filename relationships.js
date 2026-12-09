(function () {
  'use strict';

  const typeName = {stock:'종목',etf:'ETF',sector:'업종',theme:'테마',index:'지수',metric:'시장 참고 지표'};
  const localIndexes = new Set(['KOSPI','KOSDAQ']);
  const knownMetrics = new Set(['VIX','NQ','BTC']);
  const adj = new WeakMap();
  const safe = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const enc = encodeURIComponent;
  function split(entity) {
    const pos = entity.indexOf(':');
    return [entity.slice(0,pos),entity.slice(pos+1)];
  }
  function index(master) {
    if (adj.has(master)) return adj.get(master);
    const idx = new Map();
    for (const e of master.edges || []) {
      if (!e || !e.from || !e.to || !e.src || !e.as_of) continue;
      [e.from, e.to].forEach(id => {
        if (!idx.has(id)) idx.set(id,[]);
        idx.get(id).push(e);
      });
    }
    adj.set(master, idx);
    return idx;
  }
  function entityInfo(kind,id,data) {
    const m=data.master||{}, d=data.details||{};
    if (kind==='kr' && localIndexes.has(id)) kind='index';
    const sectorId = kind==='sector' && Object.hasOwn(m.sectors||{},id) ? id :
      kind==='sector' ? Object.keys(m.sectors||{}).find(k=>m.sectors[k].n===id) : null;
    const name = ({
      stock:()=>m.instruments?.[id]?.[0] || d.stocks?.[id]?.n,
      etf:()=>d.etfs?.[id]?.n,
      sector:()=>m.sectors?.[sectorId]?.n,
      theme:()=>m.themes?.find(x=>String(x.id)===id)?.n,
      index:()=>d.indices?.[id]?.n||({KOSPI:'코스피',KOSDAQ:'코스닥'}[id]),
      metric:()=>data.market?.cards?.find(x=>x.key===id)?.label||({BTC:'비트코인 · KRW-BTC'}[id])
    })[kind]?.();
    if (kind==='index' && !name && /^[A-Z][A-Z0-9._-]{0,15}$/.test(id)) {
      return {kind:'metric',id,name:id,href:'#metric/'+enc(id)};
    }
    return name ? {kind,id:sectorId || id,name,href:kind==='metric'?'#metric/'+enc(id):'#detail/'+kind+'/'+enc(sectorId||id)} : null;
  }
  function eventAt(e) { return String(e.announce_at || (e.date+'T'+(e.time||''))); }
  function eventRecord(e) {
    return {name:e.name, href:'#event/'+enc(eventAt(e))+'/'+enc(e.name),
      kind:'발표', detail:e.announce_label||e.date, source:e.src||'경제 일정', date:e.date};
  }
  function upcoming(data,n) {
    return (data.schedule||[]).filter(e=>e.name&&e.date>=String(data.as_of||'')&&Number(e.importance)>=2).slice(0,n);
  }
  function groupDetail(kind,id,data) {
    const m=data.master||{}, idx=index(m);
    const info=entityInfo(kind,id,data);
    const join=kind==='sector'?(info?.id||id):id;
    const key=kind+':'+join;
    const buckets=new Map();
    const add=(group,item)=>{
      if (!buckets.has(group)) buckets.set(group,new Map());
      const b=buckets.get(group);
      if (!b.has(item.href)) b.set(item.href,item);
    };
    const edges=[...(idx.get(key)||[])];
    if(kind==='index'&&localIndexes.has(id)) edges.push(...(idx.get('kr:'+id)||[]));
    if(kind==='metric'&&!knownMetrics.has(id)) edges.push(...(idx.get('index:'+id)||[]));
    for (const e of edges) {
      const dest=(e.from===key||e.from==='kr:'+id&&kind==='index'||e.from==='index:'+id&&kind==='metric')?e.to:e.from;
      const [pk,pid]=split(dest), peer=entityInfo(pk,pid,data);
      if (!peer) continue;
      let group, detail, rank=0;
      if (e.type==='stock_etf') {
        group=kind==='etf'?'편입 종목':'이 종목을 담은 ETF';
        rank=Number(e.weight)||0;
        detail=rank?'ETF 편입 비중 '+rank.toLocaleString('ko-KR')+'%':'편입 확인 · 비중 미제공';
      } else if (e.type==='sector_stock') {
        group=kind==='sector'?'소속 종목':'소속 업종';
        detail=e.basis||'거래소 업종 분류';
      } else if (e.type==='sector_etf') {
        group=kind==='etf'?(pk==='theme'?'연결 테마':'연결 업종'):'관련 ETF';
        rank=e.role==='primary'?1:0;
        detail=e.role==='primary'?'주 분류':e.role==='secondary'?'보조 분류':'분류 매핑';
      } else if (e.type==='theme_stock') {
        group=kind==='theme'?'테마 상위 종목':'연결 테마';
        detail=e.basis||'테마 상위 종목';
      } else if (e.type==='us_kr'&&Number.isFinite(e.r)) {
        group='시장 동행성 · 인과관계 아님';rank=Math.abs(e.r);
        detail='상관계수 '+e.r.toFixed(2)+(e.n?' · '+e.n+'개 관측':'');
      } else continue;
      const source={sector_stock:'업종 분류',theme_stock:'테마 수급 자료',stock_etf:'ETF 보유 내역',sector_etf:'업종·테마 ETF 매핑',us_kr:'종가 상관 자료'}[e.type]||e.src;
      add(group,{...peer,kind:typeName[peer.kind]||peer.kind,detail,source,date:e.as_of,rank});
    }
    if (kind==='stock') {
      const st=data.details?.stocks?.[id];
      const special=[['flow','수급·유통비율',Boolean(st?.float||st?.fm)],['short','공매도',Boolean(st?.sh)]];
      for (const [sec,name,show] of special) if(show) add('같은 종목의 데이터',{name,href:'#detail/stock/'+enc(id)+'?sec='+sec,kind:'종목 안',detail:'현재 종목 유지',source:'종목 상세',date:st?.d});
    }
    if (kind==='index' && localIndexes.has(id)) {
      upcoming(data,3).forEach(e=>add('시장과 함께 볼 일정 · 영향 미검증',eventRecord(e)));
    }
    return buckets;
  }
  function render(list,title,caption) {
    const en=window.RadarLocale?.language==='en', t=s=>window.RadarLocale?.text(s)||s;
    const groups=[...list].filter(([,items])=>items.size).map(([label,items])=>({label:t(label),items:[...items.values()]
      .sort((a,b)=>(b.rank||0)-(a.rank||0)||a.name.localeCompare(b.name,en?'en':'ko'))
      .map(item=>({...item,name:t(item.name),kind:t(item.kind),detail:t(item.detail),source:[t(item.source),window.RadarLocale?.formatDate(item.date)||item.date].filter(Boolean).join(' · ')}))}));
    return {title:t(title),caption:t(caption),groups,more:n=>en?'Show '+n+' more':'나머지 '+n+'개 보기',less:en?'Show less':'접기'};
  }
  function mount(host,model) {
    if(host&&window.RadarA2UI) RadarA2UI.mount(host,model,{acceptRoute:x=>/^#(?:detail|metric|event|day)\/[^\s]+$/.test(x)});
  }
  function detail(kind,id,data) {
    return render(groupDetail(kind,id,data),'연결 관계','분류, 편입 비중, 상관을 구분했습니다. 항목을 누르면 해당 상세 화면으로 이동합니다.');
  }
  function events(data, date, current) {
    const bucket=new Map();
    if(current && date) bucket.set('같은 거래일',new Map([['day',{name:date+' 거래일 보기',href:'#day/'+enc(date),kind:'거래일',detail:'한국장 반영일 기준',source:'시장 레이더',date}]]));
    const matches=new Map((data.schedule||[]).filter(e=>e.date===date&&(!current||eventAt(e)!==eventAt(current)||e.name!==current.name)).map(e=>[eventAt(e)+e.name,eventRecord(e)]));
    if(matches.size) bucket.set('같은 거래일의 다른 발표',matches);
    return render(bucket,'일정 연결','같은 한국장 반영일로 연결합니다. 발표 간 인과를 뜻하지 않습니다.');
  }
  window.RadarRelations={entityInfo,groupDetail,detail,events,mount,eventAt,upcoming};
})();
