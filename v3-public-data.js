/* Transform published snapshots only. No prototype observations, estimates or user records. */
(() => {
  'use strict';
  const A = v => Array.isArray(v) ? v : [];
  const T = v => typeof v === 'string' ? v : '';
  const N = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const fmt = new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
  const num = v => N(v) === null ? '' : fmt.format(v);
  const signed = v => N(v) === null ? '' : (v > 0 ? '+' : '') + num(v);
  const iso = v => T(v).match(/^\d{4}-\d\d-\d\d/)?.[0] || '';
  const md = v => iso(v) ? iso(v).slice(5).replace('-','/') : T(v).replace(/^([0-9]{2})-([0-9]{2})$/,'$1/$2');
  const dow = v => iso(v) ? ['일','월','화','수','목','금','토'][new Date(iso(v)+'T00:00:00Z').getUTCDay()] || '' : '';
  const ratio = (a,b) => N(a)!==null && N(b)!==null && b!==0 ? (a/b-1)*100 : null;
  const stars = v => Number.isInteger(v) && v>=1 && v<=3 ? '★'.repeat(v) : '';
  const tones = {
    good:'width:10px;height:10px;border-radius:50%;background:var(--ink)',
    part:'width:10px;height:10px;border-radius:50%;border:1px solid var(--ink);background:linear-gradient(90deg,var(--ink) 50%,transparent 50%)',
    bad:'width:10px;height:10px;border-radius:50%;border:1px solid var(--i3)',
    warn:'width:10px;height:10px;border-radius:50%;border:1px dashed var(--wn)',
    neutral:'width:9px;height:2px;background:var(--i3)',
    none:'width:4px;height:4px;border-radius:50%;background:var(--i3)',
    live:'width:10px;height:10px;border-radius:50%;border:2px solid var(--up)'
  };
  const tickScale = values => {
    if (!values.length) return [];
    const low=Math.min(...values), high=Math.max(...values);
    if(low===high)return [low];
    const span=(high-low)/4, base=Math.pow(10,Math.floor(Math.log10(span)));
    const step=([1,2,2.5,5,10].find(x=>x>=span/base)||10)*base;
    const start=Math.ceil(low/step)*step;
    return Array.from({length:Math.max(0,Math.floor((high-start)/step)+1)},(_,i)=>start+i*step);
  };
  const href = v => {
    try {const u=new URL(v);return u.protocol==='https:'?u.href:'';} catch(_){return '';}
  };
  const cardStatus = c => [T(c.as_of),T(c.state)].filter(Boolean).join(' · ');
  const flowRows = (x,flow,internals) => {
    const b=A(internals.markets).filter(y=>y.market===x.market && iso(y.date)===iso(x.asof || flow.as_of)).at(-1)||{};
    const vals=[
      ['외국인',N(x.f_net),N(x.f_d1),N(x.f_avg),T(x.f_phase)],
      ['기관',N(x.i_net),N(x.i_d1),N(x.i_avg),T(x.i_phase)],
      ['개인',N(x.p_net),N(x.p_d1),N(x.p_avg),''],
      ['외국인+기관',N(x.pair),N(x.f_d1)!==null&&N(x.i_d1)!==null?x.f_d1+x.i_d1:null,
        N(x.f_avg)!==null&&N(x.i_avg)!==null?x.f_avg+x.i_avg:null,'합계']
    ].filter(r=>r[1]!==null);
    const max = Math.max(0,...vals.flatMap(r=>r.slice(1,4).filter(v=>v!==null).map(Math.abs)));
    return {max:max || null,br:[N(b.up_ratio) ?? N(x.breadth),N(b.up),N(b.down)],sum:T(x.detail)||T(x.state),rows:vals,
      asOf:T(x.asof || flow.as_of),status:T(x.status || flow.status)};
  };
  window.V3PublicData = function V3PublicData(core={},extras={}) {
    core=core||{};extras=extras||{};
    const market=core.market||{}, meta=core.meta||{}, board=extras.board||{}, ls=core.longshort||{};
    const now=typeof extras.now==='number'&&Number.isFinite(extras.now)?extras.now:Date.now();
    const inter=core.internals||{}, f=core.flow||{}, wh=core.whale||{}, sc=core.scorecard||{}, cal=core.calendar||{};
    const marketDate=iso(meta.market_date)||iso(meta.market_date_label)||iso(market.as_of_run);
    const year=Number(marketDate.slice(0,4)), cards=new Map(A(market.cards).map(x=>[x.key,x]));
    const toISO = d => {
      if (iso(d)) return iso(d);
      if (!year||!/^\d\d[-/]\d\d$/.test(T(d))) return '';
      const suffix=d.replace('/','-'), y=marketDate && suffix>marketDate.slice(5)?year-1:year;
      const day=y+'-'+suffix;
      return Number.isFinite(Date.parse(day+'T00:00:00Z')) ? day : '';
    };
    const per = {};
    for (const key of ['KOSPI','KOSDAQ']) {
      const sp=market.sparks?.[key]||{}, pub=extras.charts?.[key]||{};
      const hist=A(pub.daily);
      const points=new Map();
      const hasSparks=A(sp.dates).length>0;
      if (!hasSparks) for (const [d,,,,close] of hist.slice(-15)) {
        const day=toISO(d);
        if(day&&N(close)!==null)points.set(day,{value:close,chg:null});
      }
      if (hasSparks) A(sp.dates).forEach((d,i)=>{
        const day=toISO(d), value=N(A(sp.closes)[i]);
        // Never attach a close-to-close value to a potentially intraday sample.
        const chg=A(sp.changes).length===A(sp.dates).length?N(A(sp.changes)[i]):null;
        if(day&&value!==null)points.set(day,{value,chg});
      });
      const q=cards.get(key)||market.kr?.[key]||{};
      const qDay=iso(q.as_of), qValue=N(q.value)??N(q.close);
      if(qDay&&qValue!==null)points.set(qDay,{value:qValue,chg:N(q.pct)});
      per[key]={points,q,source:hasSparks?'snapshot':hist.length?'daily':null};
    }
    const keys=['KOSPI','KOSDAQ'];
    const [k1,k2]=keys.map(k=>per[k].points);
    // Both tabs use one rail: only the intersection if both markets have observations.
    const aligned=(k1.size&&k2.size?[...k1.keys()].filter(d=>k2.has(d)):[...(k1.size?k1:k2).keys()]).sort().slice(-15);
    const ser={};
    for (const key of keys) {
      const {points,q,source}=per[key];
      const days=aligned.filter(d=>points.has(d));
      const closes=days.map(d=>points.get(d).value), chg=days.map(d=>points.get(d).chg);
      const current=N(q.value)??N(q.close)??closes.at(-1)??null;
      const prior=days.length>1?days.length-2:null, low=days.length?closes.indexOf(Math.min(...closes)):null;
      const refs=[['이전 관측값',prior],['표시 구간 최저',low],['첫 관측값',days.length?0:null]];
      const cmp=refs.filter(([,i])=>i!==null).map(([label,i])=>
        [label+' · '+md(days[i]),num(closes[i]),ratio(current,closes[i]),2]);
      ser[key]={name:key==='KOSPI'?'코스피':'코스닥',en:key,val:current,pct:N(q.pct),der:-1,
        closes,chg,ticks:tickScale(closes),cmp,iso:days,dates:days.map(md),asOf:T(q.as_of),
        status:T(q.state),source};
    }
    const byDate=new Map(A(cal.history).map(r=>[iso(r.iso),r]));
    const verdict = d => {
      const v=byDate.get(d);
      const tone = v?.tone==='hit'?'good':v?.tone==='miss'?'bad':v?.tone==='partial'?'part':T(v?.tone);
      return [Object.hasOwn(tones,tone)?tone:'none',T(v?.verdict),T(v?.scenario)];
    };
    const flow=Object.fromEntries(keys.map(k=>[k,flowRows(A(f.markets).find(x=>x.market===k)||{},f,inter)]));
    const quotes=A(market.cards).map(q=>{
      const key=T(q.key), selected=ser[key];
      return {k:T(q.label),at:cardStatus(q),v:num(q.value),d:N(q.pct)===null?'':signed(q.pct)+'%',
        col:N(q.pct)===null?'var(--i2)':q.pct>0?'var(--up)':q.pct<0?'var(--dn)':'var(--i2)',
        cmp:T(q.note),key:selected?key:'',to:selected?'idx':key==='VIX'?'risk':'relay',
        status:T(q.state),asOf:T(q.as_of),rawValue:N(q.value),rawPct:N(q.pct)};
    });
    if (flow.KOSPI.rows.length) {
      const foreign=flow.KOSPI.rows.find(r=>r[0]==='외국인');
      if (foreign) quotes.push({k:'외국인 순매수 · 코스피',at:flow.KOSPI.asOf,v:signed(foreign[1])+'억 원',
        d:'',col:foreign[1]>=0?'var(--up)':'var(--dn)',cmp:foreign[4],key:'',to:'flow',rawValue:foreign[1]});
      const [br,up,down]=flow.KOSPI.br;
      if (br!==null) quotes.push({k:'상승 종목 비율 · 코스피',at:flow.KOSPI.asOf,v:num(br)+'%',d:'',col:'var(--i2)',
        cmp:up===null||down===null?'':num(up)+' 상승 / '+num(down)+' 하락',key:'',to:'flow',rawValue:br});
    }
    const gauge=A(sc.gauge?.rows).slice().sort((a,b)=>T(a.as_of_date).localeCompare(T(b.as_of_date))).map(x=>[
      md(x.as_of_date),[md(x.window_start),md(x.window_end)].filter(Boolean).join('–')+
        (N(x.event_count)===null?'':' · '+x.event_count+'건'),N(x.long_pct),N(x.short_pct),T(x.regime),
      N(x.next_chg)===null?'':signed(x.next_chg)+'%',x.hit===1||x.hit===true?'hit':x.hit===0||x.hit===false?'miss':x.next_date?'none':'pend']);
    const drivers=A(ls.drivers).map(x=>{
      const unit=x.unit==='pct'?'%':'', a=N(x.actual), r=N(x.ref), delta=a===null||r===null?null:a-r;
      const compact=v=>!unit&&Math.abs(v)>=100000?num(v/10000)+'만':num(v)+unit;
      return [T(x.name),stars(x.importance),a===null?'':compact(a),r===null?'':compact(r),
        delta===null?'':(delta>0?'+':'')+(unit?signed(delta).replace(/^\+/,'')+'%p':compact(delta))];
    });
    const risk=[];
    const addRisk=(k,at,val,v,ref=null,cmp='',d='',verdict='')=>{
      if(N(val)===null)return;
      const lo=ref===null?val:Math.min(val,ref), hi=ref===null?val:Math.max(val,ref);
      risk.push({k,at:T(at),val,v,lo:lo===hi?null:lo,hi:lo===hi?null:hi,ref,cmp,d,verdict,calm:null});
    };
    const vix=cards.get('VIX');
    if(vix) addRisk(T(vix.label)||'VIX 변동성',cardStatus(vix),vix.value,num(vix.value),null,T(vix.note));
    if(wh.pcr) addRisk('풋콜비율',wh.pcr.as_of,wh.pcr.value,num(wh.pcr.value),null,'',signed(wh.pcr.delta));
    if(wh.credit) addRisk('하이일드 스프레드',wh.credit.as_of,wh.credit.oas,num(wh.credit.oas)+'%',
      null,'',N(wh.credit.chg5d)===null?'':signed(wh.credit.chg5d)+'bp');
    const liquidity=core.extra?.liquidity;
    if(N(liquidity?.credit)!==null) {
      const current=liquidity.credit/10000, change=N(liquidity.credit_5d);
      const ref=change===null?null:(liquidity.credit-change)/10000;
      addRisk('신용융자',liquidity.date,current,num(current)+'조',ref,
        ref===null?'':'5일 전 '+num(ref)+'조',change===null?'':signed(change/10000)+'조');
    }
    const shortM=A(board.short?.markets||core.short?.markets).find(x=>x.market==='KOSPI');
    const shortValue=N(shortM?.ratio);
    if(shortValue!==null) {
      const ref=N(shortM.avg20);
      addRisk('공매도 비중 · 코스피',shortM.as_of||board.short?.as_of,shortValue,num(shortValue)+'%',
        ref,ref===null?'':'20일 평균 '+num(ref)+'%',ref===null?'':signed(shortValue-ref)+'%p');
    }
    const normEvent = n => T(n).replace(/\s*\(\d+월\)\s*$/,'').replace(/\s+/g,'').toLowerCase();
    const kstParts=stamp=>{
      const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
      const o=Object.fromEntries(f.formatToParts(new Date(stamp)).map(x=>[x.type,x.value]));
      return [o.year+'-'+o.month+'-'+o.day,o.hour+':'+o.minute];
    };
    const events=A(core.schedule).filter(x=>x&&T(x.name)).map(x=>{
      const announced=T(x.announce_at), parsed=/[+-]\d\d:\d\d$|Z$/.test(announced)?Date.parse(announced):NaN;
      const atMs=Number.isFinite(parsed)?parsed:null;
      const [day,time]=atMs===null?[iso(announced)||iso(x.date),'']:kstParts(atMs);
      const rows=A(sc.macro?.rows).filter(q=>q.event_date===day&&q.event_time_kst===time&&normEvent(q.event_name)===normEvent(x.name));
      const match=rows.length===1?rows[0]:null, lo=N(match?.forecast_low), hi=N(match?.forecast_high), mid=N(match?.consensus_val);
      const cons=lo!==null&&hi!==null&&hi>lo?[lo,hi,mid,Math.min(lo,mid??lo),Math.max(hi,mid??hi)]:null;
      return {id:T(x.id)||[announced||T(x.date),x.name].join('|'),d:md(day)+(dow(day)?' ('+dow(day)+')':''),
        t:time,at:atMs===null?null:atMs/1000,atMs,name:x.name,imp:stars(x.importance),cons,
        impactDate:iso(x.date),announcementDate:day,
        note:[T(x.forecast)?'예상 '+x.forecast:'',T(x.announce_label)].filter(Boolean).join(' · '),
        announced,status:atMs===null?'time_unverified':atMs>=now?'scheduled':'elapsed',href:href(x.url),source:T(x.src)};
    }).sort((a,b)=>(a.atMs??Infinity)-(b.atMs??Infinity));
    const picks=A(board.picks ?? core.picks).filter(x=>T(x.ticker||x.code)).map(x=>{
      const p={rank:N(x.rank),code:T(x.ticker||x.code),name:T(x.name),sec:T(x.sector),px:N(x.price),chg:N(x.chg),
        score:N(x.score),e1:N(x.entry1),e2:N(x.entry2),tg:N(x.target),st:N(x.stop),rr:N(x.rr),
        grade:T(x.entry_grade)||T(x.grade),rsi:N(x.rsi),f5:N(x.frgn_5d),sh:N(x.short_ratio),per:N(x.per),
        rs:A(x.reasons).filter(v=>typeof v==='string'),asOf:T(x.run_at)};
      p.up=ratio(p.tg,p.px);p.dn=ratio(p.st,p.px);p.toE=ratio(p.e1,p.px);
      p.now=p.up===null||p.dn===null||p.dn===0?null:p.up/Math.abs(p.dn);
      return p;
    });
    /* 순환매 2단계 판정에 쓰는 원필드(state·score·breadth·value_eok)를 그대로 넘긴다.
     * 표기 단계에서 다시 계산하지 않도록 원값을 보존한다(새 값 계산·추정 없음). */
    const sector=(x,intraday)=>({id:T(x.id),name:T(x.name),pct:N(x.chg),x:N(x.surge),br:N(x.breadth),
      st:T(x.state)||T(x.note),hot:/과열/.test(T(x.state)),lead:T(x.lead),lc:N(x.lead_chg),
      amt:N(x.value_eok)===null?'':num(x.value_eok)+'억',asOf:intraday?T(market.as_of_run):T(core.sectors?.as_of),
      score:N(x.score),valueEok:N(x.value_eok),breadth:N(x.breadth),state:T(x.state)});
    const days=A(sc.picks?.by_day).map(x=>[md(x.date),N(x.graded)>0?N(x.hit):-1,N(x.avg),N(x.bench),N(x.n)]);
    const macro=A(sc.macro?.rows).filter(x=>[x.forecast_low,x.forecast_high,x.actual_val].every(v=>N(v)!==null))
      .map(x=>[T(x.event_name),md(x.event_date),x.forecast_low,x.forecast_high,x.actual_val,N(x.hit_range),
        num(x.actual_val),num(x.forecast_low)+' – '+num(x.forecast_high)]);
    const story = extras.story || extras.stories || {};
    const stories=A(story.stories?.items||story.items||(Array.isArray(story.stories)?story.stories:null)).map(x=>({
      id:T(x.id),kind:({sector:'섹터',flow:'수급',relay:'릴레이'})[x.kind]||T(x.kind),kindKey:T(x.kind),title:T(x.title),
      icon:({sector:'sector',flow:'flowin',relay:'globe'})[x.kind]||'dot',asOf:T(x.as_of),
      route:T(x.id)?'#story/'+encodeURIComponent(x.id):'',chip:T(x.subtitle),chips:[],
      nodes:A(x.nodes).map(y=>[T(y.step),T(y.text),y.confidence==='observed'?'o':y.confidence==='inferred'?'i':'',T(y.src),T(y.as_of)])}));
    const relay=A(core.relay?.regions).filter(x=>N(x.avg_pct)!==null).map(x=>[T(x.label),[T(x.state),T(x.mood)].filter(Boolean).join(' · '),x.avg_pct,T(core.relay.generated_at)]);
    const hub=A(core.content?.items).filter(x=>x.status==='public' && x.linkable!==false && href(x.url))
      .map(x=>[T(x.kind),T(x.title),md(x.date),href(x.url)]);
    const search=A(extras.search?.search_index||core.search_index);
    const index=[...A(core.sectors?.inflow).filter(x=>T(x.id)&&T(x.name)).map(x=>({g:'업종',label:T(x.name),sub:T(x.id),act:'sector',key:T(x.id),top:false})), ...picks.map(x=>({g:'종목',label:x.name,sub:x.code,act:'stock',key:x.code,top:true,route:'#detail/stock/'+encodeURIComponent(x.code)})),
      ...keys.filter(k=>ser[k].val!==null).map(k=>({g:'지수',label:ser[k].name,sub:k,act:'index',key:k,top:true,route:'#detail/index/'+k})),
      ...search.filter(x=>T(x.n)&&T(x.t)&&!picks.some(a=>a.code===x.t)).map(x=>({
        g:x.m==='ETF'?'ETF':'종목',label:x.n,sub:x.t,act:x.m==='ETF'?'etf':'stock',key:x.t,top:false,
        route:/^[0-9A-Z]{6}$/.test(x.t)?'#detail/'+(x.m==='ETF'?'etf':'stock')+'/'+encodeURIComponent(x.t):'#view/explore/picks'}))];
    const okItems=[['국내 지수',T(market.as_of_run)],['롱·숏 국면',T(ls.as_of)],['관찰 TOP 5',T(picks[0]?.asOf||board.as_of)],
      ['섹터 · 수급',T(f.as_of||core.sectors?.as_of)],vix&&['VIX',cardStatus(vix)]].filter(x=>x&&x[1]);
    const checks=[];
    const nowKst=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
    if (!marketDate) checks.push(['누락','시장 기준일','공개 스냅샷에 기준일이 없습니다.']);
    else if(marketDate<nowKst) checks.push(['시차','공개 시장 기준일',marketDate+' 공개 스냅샷 · 현재 국내 장중값이 아닙니다.']);
    A(market.cards).filter(x=>T(x.state)==='지연').forEach(x=>checks.push(['지연',T(x.label),cardStatus(x)]));
    if(!aligned.length)checks.push(['누락','지수 관측값','공개 비교용 관측값이 없습니다.']);
    const next=events.find(x=>x.atMs!==null&&x.atMs>=now);
    const conclusions=[
      {k:'방향',v:T(ls.headline),s:T(ls.as_of),to:'dir'},
      {k:'위험 지표',v:T(wh.verdict),s:T(wh.as_of),to:'risk'},
      {k:'관찰 종목',v:picks.length?picks.length+'종목':'',s:T(picks[0]?.asOf),to:'top5'},
      {k:'다음 변수',v:T(next?.name),s:next?[next.d,next.t].filter(Boolean).join(' '):'',to:'events'}
    ];
    return {dates:aligned.map(md),iso:aligned,dows:aligned.map(dow),ser,verd:aligned.map(verdict),
      scen:aligned.map(d=>T(byDate.get(d)?.scenario)),tones,gauge,drivers,risk,flow,events,picks,
      sectors:A(core.sectors?.inflow).map(x=>sector(x,false)),intraday:A(core.sectors?.intraday).map(x=>sector(x,true)),
      sectorsAt:T(core.sectors?.as_of),
      days,macro,stories,relay,hub,checks,okItems,index,quotes,conclusions,asOf:T(meta.generated_at||market.as_of_run),
      marketDate,snapshotStatus:marketDate?'public_snapshot':'missing',scoreSummary:{picks:sc.picks||{},macro:sc.macro||{},gauge:sc.gauge||{}},
      storyRef:T(core.story_ref),longshort:{long:N(ls.long),short:N(ls.short),headline:T(ls.headline),asOf:T(ls.as_of)},
      upcoming:next||null,domesticNotice:marketDate&&marketDate<nowKst?'공개 기준일 '+marketDate+' · 현재 장중값 아님':''};
  };
})();
