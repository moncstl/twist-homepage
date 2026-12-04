(function () {
  'use strict';

  const intradayPattern=(function () {
  'use strict';
  // Start-labeled Korean cash-session bars only. Stop before historical
  // closing auction boundary; a coarse bar cannot recover a shorter window.
  const OPEN=9*60, STOP=15*60+20, MIN_SAMPLE=30, EDGE=0.25;
  const clock=s=>Number(s.slice(11,13))*60+Number(s.slice(14,16));
  const label=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const bucket=n=>Math.min(4,n);
  const empty=()=>({up:0,down:0,flat:0,n:0});
  const add=(x,k)=>{x[k]++;x.n++;};
  const group=(bars,daily,width)=>{
    const sessions=new Map();
    for(const r of bars){
      const d=r[0].slice(0,10), m=clock(r[0]);
      if(!sessions.has(d))sessions.set(d,new Map());
      if(m>=OPEN&&m+width<=STOP&&(m-OPEN)%width===0)sessions.get(d).set(m,r);
    }
    const dates=[...sessions.keys()].sort();
    for(const r of daily) if(r[0]>=(dates[0]||'z')&&r[0]<=dates.at(-1)&&!sessions.has(r[0]))
      sessions.set(r[0],new Map()); // Break streak when a known session lacks bars.
    return [...sessions.entries()].sort(([a],[b])=>a.localeCompare(b));
  };
  function study(bars,daily,width){
    const sessions=group(bars,daily,width), horizon=Math.max(30,width);
    return stamp=>{
      const at=clock(stamp), d=stamp.slice(0,10), end=at+horizon;
      if(at<OPEN||end>STOP||(at-OPEN)%width!==0) return null;
      const baseline=empty(), history={};
      let prior=null, run=0, comparable=null, noStreak=empty();
      for(const [date, points] of sessions){
        if(date>=d)break; // Date under review is never used to count its own outcome.
        let valid=true;
        for(let m=at;m<end;m+=width)if(!points.has(m)){valid=false;break;}
        const start=points.get(at)?.[1], finish=points.get(end-width)?.[4];
        if(!valid||!Number.isFinite(start)||start<=0||!Number.isFinite(finish)||finish<=0){
          prior=null;run=0;continue;
        }
        const delta=(finish/start-1)*100, eps=1e-9;
        const direction=delta>=EDGE-eps?'up':(delta<=-EDGE+eps?'down':'flat');
        add(baseline,direction);
        if(prior&&run>=2) add(history[prior+bucket(run)]??=empty(),direction);
        else add(noStreak,direction);
        if(direction==='flat'){prior=null;run=0;}
        else{run=prior===direction?run+1:1;prior=direction;}
      }
      if(prior&&run>=2)comparable=history[prior+bucket(run)]||empty();
      return {at,end,startLabel:label(at),endLabel:label(end),prior,run,baseline,comparable,noStreak,
        status:!comparable?'no_streak':comparable.n<MIN_SAMPLE?'insufficient':'research'};
    };
  }
  return {study, MIN_SAMPLE, STOP};
})();

  // Frozen pilot aggregates only; do not use these as historical as-of probabilities.
  const overnightStudy={"index-KOSPI":{"until":"2026-12-03","all":{"pattern":[1,0,1,0],"baseline":[79,17,25,37]},"shocks":{"2025-12-15":false,"2025-12-18":false,"2026-01-21":false,"2026-02-05":false,"2026-02-06":false,"2026-02-13":false,"2026-03-09":false,"2026-03-13":false,"2026-03-23":false,"2026-03-27":false,"2026-03-30":false,"2026-05-18":false,"2026-06-08":false,"2026-06-11":false,"2026-06-24":false,"2026-07-24":false,"2026-07-30":false,"2026-10-15":false,"2026-10-19":false,"2026-10-23":false,"2026-11-02":true,"2026-11-06":false,"2026-11-17":false,"2026-11-20":false,"2026-11-23":false},"holdout":"2026-09-01"},"index-KOSDAQ":{"until":"2026-12-03","all":{"pattern":[2,0,1,1],"baseline":[70,12,19,39]},"shocks":{"2025-12-15":false,"2025-12-18":false,"2026-01-21":false,"2026-02-05":false,"2026-02-06":false,"2026-02-13":false,"2026-03-09":false,"2026-03-13":false,"2026-03-23":false,"2026-03-27":false,"2026-03-30":false,"2026-05-18":false,"2026-06-08":false,"2026-06-11":true,"2026-06-24":false,"2026-07-24":false,"2026-07-30":false,"2026-10-15":false,"2026-10-19":false,"2026-10-23":false,"2026-11-02":true,"2026-11-06":false,"2026-11-17":false,"2026-11-20":false,"2026-11-23":false},"holdout":"2026-09-01"}};
  const labels = [['daily','일봉 · 1년'], ['5','5분'], ['10','10분'], ['15','15분'], ['30','30분'], ['60','60분']];
  const text=k=>window.RadarLocale?.text(k)||k;
  const controls=[['5','MA5'],['20','MA20'],['60','MA60'],['120','MA120'],['bb','Bollinger (20, 2σ)'],['rsi','RSI (14)'],['macd','MACD'],['volume','거래량'],['levels','공개 참고 가격선'],['crosses','MA5/20 교차'],['dc20','돌파 채널 (20)'],['dc55','돌파 채널 (55)']];
  const PAGE_SIZE = 240;
  const word=(ko,en)=>document.documentElement.lang.toLowerCase().startsWith('en')?en:ko;
  function historyPage(data, page) {
    const pages=Math.max(1,Math.ceil(data.length/PAGE_SIZE));
    const p=Math.min(pages-1,Math.max(0,page));
    const end=data.length-p*PAGE_SIZE;
    return {bars:data.slice(Math.max(0,end-PAGE_SIZE),end),page:p,pages,total:data.length};
  }
  function loadChart(key) {
    if (requests.has(key)) return requests.get(key);
    const req=fetch('data/charts/'+key+'.json').then(async r=>{
      if (!r.ok) return {fault:r.status===404?'missing':'failed'};
      const raw=await r.json();
      if (!raw||typeof raw!=='object'||Array.isArray(raw)) return {fault:'failed'};
      const daily=rows(raw.daily,false);
      const periods=Object.fromEntries(labels.slice(1).map(([k])=>[k,rows(raw.minute?.[k],true)]));
      if (!daily.length&&!Object.values(periods).some(x=>x.length)) return {fault:'failed'};
      return {model:{...raw,daily,minute:periods}};
    }).catch(()=>({fault:'failed'})).then(result=>{
      if (result.fault&&requests.get(key)===req) requests.delete(key);
      return result;
    });
    requests.set(key,req);
    return req;
  }
  const imports = new Map(), requests = new Map(), mounted = new WeakMap();
  const fmt = new Intl.NumberFormat('ko-KR',{maximumFractionDigits:4});
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const minute = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
  function time(s) {
    s = String(s).trim().replace(' ','T');
    if (!(day.test(s) || minute.test(s))) return NaN;
    const t = Date.parse(s + (s.length === 10 ? 'T00:00Z' : 'Z'));
    return Number.isFinite(t) && new Date(t).toISOString().slice(0,s.length) === s ? t : NaN;
  }
  function rows(raw, intraday) {
    const out = new Map();
    (Array.isArray(raw)?raw:[]).forEach(r => {
      if (!Array.isArray(r) || !Number.isFinite(time(r[0])) || (intraday ? !minute.test(r[0]) : !day.test(r[0]))) return;
      const n = v => v == null || String(v).trim() === '' ? null : Number(v);
      let [o,h,l,c,v] = r.slice(1,6).map(n);
      if (!Number.isFinite(c)) return;
      if ([o,h,l].some(x=>x!=null) && (!([o,h,l].every(Number.isFinite)) || l>Math.min(o,c) || h<Math.max(o,c))) return;
      out.set(r[0],[r[0],o??null,h??null,l??null,c,Number.isFinite(v)&&v>=0?v:null]);
    });
    return [...out.values()].sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function year(data) {
    if (!data.length) return data;
    const last = data.at(-1)[0], dt = new Date(time(last));
    dt.setUTCFullYear(dt.getUTCFullYear()-1);
    const cutoff = dt.toISOString().slice(0,10);
    return data.filter(r=>r[0]>=cutoff);
  }
  function aggregate(input, size) {
    if (size === 5) return input;
    const groups = new Map();
    input.forEach(r => {
      const t = time(r[0]), anchor = Math.floor(t/(size*60000))*size*60000;
      if (!groups.has(anchor)) groups.set(anchor,[]);
      groups.get(anchor).push(r);
    });
    const result = [];
    groups.forEach((grp,t) => {
      if (grp.length !== size/5 || grp.some((r,i) => time(r[0]) !== t + i*300000 || r[1] === null)) return;
      result.push([grp[0][0],grp[0][1],Math.max(...grp.map(r=>r[2])),Math.min(...grp.map(r=>r[3])),grp.at(-1)[4],grp.every(r=>r[5]!=null)?grp.reduce((s,r)=>s+r[5],0):null]);
    });
    return result;
  }
  function parse(raw) {
    const is = (x,y) => x.length===y.length && x.every((v,i)=>v===y[i]);
    const lines = raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(x=>x.trim());
    const header = (lines.shift()||'').toLowerCase().split(',').map(s=>s.trim());
    const short = ['date','close'];
    const base = ['date','open','high','low','close'];
    if (!is(header,short) && !is(header,base) && !is(header,[...base,'volume'])) throw Error('헤더를 확인해 주세요. 아래 CSV 형식을 사용할 수 있습니다.');
    if (!lines.length || lines.length>50000) throw Error('CSV는 1~50,000행까지 읽을 수 있습니다.');
    const daily=[],min5=[],seen = new Set();
    lines.forEach((line,i)=>{
      const a=line.split(',').map(s=>s.trim().replace(/^"|"$/g,''));
      const stamp=a[0].replace(' ','T'), t=time(stamp);
      const intra=minute.test(stamp);
      if (!Number.isFinite(t) || seen.has(stamp) || a.length!==header.length || a.slice(1).some(x=>!x||!Number.isFinite(Number(x))) ||
          (intra&&(header.length<5||t%300000!==0)) || (header.length===6&&Number(a[5])<0)) throw Error((i+2)+'행의 날짜, 숫자, 중복 또는 5분 간격을 확인해 주세요.');
      seen.add(stamp);
      (intra?min5:daily).push(header.length===2?[stamp,null,null,null,a[1]]:[stamp,...a.slice(1)]);
    });
    const a=rows(daily,false), b=rows(min5,true);
    if (a.length!==daily.length||b.length!==min5.length) throw Error('고가·저가가 시가나 종가와 맞지 않는 행이 있습니다.');
    return {daily:a,min5:b};
  }
  function html(kind, code) {
    const key = kind + '-' + String(code);
    if (!/^(stock|etf|index|metric)-[A-Z0-9]+$/i.test(key)) return '';
    return '<section id="sec-chart" class="card d-card wide candle-box" data-chart="'+key+'" aria-label="가격 차트">'+
      '<div class="candle-top"><div><h3>가격 차트</h3><p class="candle-meta">데이터 불러오는 중…</p></div>'+
      '<div class="candle-periods" role="group" aria-label="봉 간격">'+labels.map(([k,l])=>'<button type="button" data-period="'+k+'" aria-pressed="'+(k==='daily')+'">'+text(l)+'</button>').join('')+'</div></div>'+
      '<details class="tech-controls"><summary>'+text('기술분석 오버레이')+'</summary><div>'+controls.map(([k,l])=>'<label><input type="checkbox" data-tech="'+k+'"'+(['20','60'].includes(k)?' checked':'')+'>'+text(l)+'</label>').join('')+'</div><p class="tech-note"></p></details>'+
      '<div class="candle-periods" data-chart-event-toggles role="group" aria-label="'+word('이벤트 차트 표시','Chart event overlays')+'" hidden></div>'+
      '<div class="candle-periods" data-intraday-control hidden><button type="button" data-intraday-toggle aria-pressed="false">'+word('우리 지표 #1 · 장중 패턴','Our indicator #1 · Intraday pattern')+'</button></div>'+
      '<div class="candle-periods" data-overnight-control hidden><button type="button" data-overnight-toggle aria-pressed="false">'+word('우리 지표 #2 · 나스닥 급락 뒤 오전 반등','Our indicator #2 · Korea morning bounce after Nasdaq shock')+'</button></div>'+
      '<div class="candle-history" hidden><div class="candle-periods" role="group" aria-label="'+word('분봉 기간 이동','Intraday history')+'">'+
      '<button type="button" data-history="older">'+word('이전 구간','Older')+'</button>'+
      '<button type="button" data-history="newer">'+word('다음 구간','Newer')+'</button></div><p class="candle-history-meta" role="status"></p></div>'+
      '<div class="candle-plot" aria-label="가격 그래프" hidden></div><p class="candle-empty" role="status" hidden></p>'+
      '<div class="candle-load-state" hidden><p class="candle-load-note" role="status"></p><div class="candle-periods"><button type="button" class="candle-retry">'+word('다시 불러오기','Retry')+'</button></div></div>'+
      '<div class="tech-panels"></div><div class="candle-nav" hidden><label>봉 선택 <input type="range" min="0" value="0" aria-label="날짜 또는 시각으로 이동"></label><p class="candle-value"></p></div>'+
      '<section class="candle-import" data-intraday-panel aria-label="'+word('장중 패턴 통계','Intraday pattern statistics')+'" aria-live="polite" hidden></section>'+
      '<section class="candle-import" data-overnight-panel aria-label="'+word('나스닥 급락 뒤 오전 반등 통계','Overnight shock statistics')+'" aria-live="polite" hidden></section>'+
      '<div class="chart-events" aria-label="종목 관련 이벤트" hidden></div>'+
      '<p class="candle-source"></p><details class="candle-import"><summary>내 시세 CSV 불러오기</summary>'+
      '<p>일봉: <code>date,open,high,low,close,volume</code> (날짜 YYYY-MM-DD). 종가만 있으면 <code>date,close</code>.</p>'+
      '<p>분봉: 같은 OHLC 헤더에 YYYY-MM-DD HH:mm 형식으로 5분봉을 넣어 주세요. 거래량 열은 선택입니다. '+ 
      '분봉은 파일의 시각을 그대로 표시하고, 빠진 5분봉이 있으면 상위 봉을 만들지 않습니다. 파일은 업로드되지 않고 현재 탭에서만 사용됩니다.</p>'+
      '<label class="candle-file">CSV 파일 선택<input type="file" accept=".csv,text/csv"></label>'+
      '<button type="button" class="candle-reset" hidden>기본 데이터로 되돌리기</button><p class="candle-error" role="status"></p></details></section>';
  }
  function draw(host, bars, selected, technical, active, levels, eventMarks=[],pattern=null,overnight=null) {
    if (!bars.length) return;
    const w=Math.max(235,Math.floor(host.clientWidth||360)), h=235, left=8, right=w>480?76:63, top=12, bottom=31;
    const ww=w-right-left, hh=h-top-bottom;
    const nums=bars.flatMap(r=>[r[2]??r[4],r[3]??r[4]]);
    if(active.has('bb')) for(const b of technical.bb) if(b) nums.push(...b);
    for(const n of [20,55]) if(active.has('dc'+n)) for(const b of technical.channels[n]) if(b) nums.push(...b);
    if(active.has('levels')) for(const l of levels) nums.push(l.value);
    for(const n of [5,20,60,120]) if(active.has(String(n))) nums.push(...technical.averages[n].filter(Number.isFinite));
    const hi=Math.max(...nums),lo=Math.min(...nums);
    const gap=(hi-lo)*0.06 || Math.max(Math.abs(hi)*0.01,0.01);
    const step=ww/bars.length, x=i=>left+(i+0.5)*step, y=v=>top+hh*(hi+gap-v)/(hi-lo+gap*2);
    const axis=Array.from({length:5},(_,i)=>{
      const v=hi+gap-(hi-lo+2*gap)*i/4, yy=y(v);
      const label = Math.abs(v)>=1000000 ? new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:2}).format(v) : fmt.format(Math.round(v*100)/100);
      return '<path class="cg" d="M'+left+' '+yy+'H'+(w-right)+'"/><text x="'+(w-right+5)+'" y="'+(yy+4)+'">'+label+'</text>';
    }).join('');
    const dates=(bars.length>1?[0,bars.length-1]:[0]).map((i,j)=>{
      const s=bars[i][0], tag=s.length===10?s:s.slice(5).replace('T',' ');
      return '<text x="'+(j?w-right:left)+'" y="'+(h-6)+'" text-anchor="'+(j?'end':'start')+'">'+tag+'</text>';
    }).join('');
    const point=bars[selected];
    const pin=point?'<path class="cp" d="M'+x(selected)+' '+top+'V'+(h-bottom)+'"/><circle class="cp-dot" cx="'+x(selected)+'" cy="'+y(point[4])+'" r="3"/>':'';
    const plot=bars.every(r=>r[1]!=null)?bars.map((r,i)=>{
      const col=r[4]>=r[1]?'cr':'cb', px=x(i), width=Math.max(0.65,Math.min(10,step*0.67));
      return '<path class="'+col+'" d="M'+px+' '+y(r[2])+'V'+y(r[3])+'"/><rect class="'+col+'" x="'+(px-width/2)+'" y="'+Math.min(y(r[1]),y(r[4]))+'" width="'+width+'" height="'+Math.max(1,Math.abs(y(r[1])-y(r[4])))+'"/>';
    }).join(''):'<polyline class="cl" points="'+bars.map((r,i)=>x(i)+','+y(r[4])).join(' ')+'"/>';
    function line(values,klass,yy=y) {
      let path='',started=false;
      values.forEach((v,i)=>{if(v==null){started=false;return;}path+=(started?'L':'M')+x(i)+' '+yy(v);started=true;});
      return path?'<path class="'+klass+'" d="'+path+'"/>':'';
    }
    let overlays=[5,20,60,120].filter(n=>active.has(String(n))).map(n=>line(technical.averages[n],'tech-line ma-'+n)).join('');
    if(active.has('bb')) [0,1].forEach(j=>{overlays+=line(technical.bb.map(x=>x?.[j]),'tech-line tech-bb');});
    for(const n of [20,55]) if(active.has('dc'+n)) [0,1].forEach(j=>{
      overlays+=line(technical.channels[n].map(x=>x?.[j]),'tech-line '+(n===20?'ma-60':'ma-120'));
    });
    if(active.has('levels')) levels.forEach((l,i)=>{overlays+='<path class="tech-line tech-level" d="M'+left+' '+y(l.value)+'H'+(w-right)+'"/><text x="'+left+'" y="'+(y(l.value)-3)+'">'+(i+1)+'</text>';});
    if(active.has('crosses')) technical.crosses.forEach((t,i)=>{if(t) overlays+='<circle class="cross-'+t+'" cx="'+x(i)+'" cy="'+y(bars[i][4])+'" r="3"/>';});
    // Numbered lines supplement the linked, keyboard-accessible list below.
    const byIndex=new Map();
    for(const e of eventMarks) if(e.index!==null){
      if(!byIndex.has(e.index))byIndex.set(e.index,[]);
      byIndex.get(e.index).push(e.number);
    }
    const events=[...byIndex].map(([i,nums])=>{
      const px=x(i), label=nums.join('/'), tx=Math.min(w-right-10,Math.max(left+10,px));
      return '<g class="chart-event-mark" data-event-index="'+i+'" data-event-mark="'+label+'">'+
        '<path d="M'+px+' '+(top+14)+'V'+(h-bottom)+'"/><circle cx="'+tx+'" cy="'+(top+9)+'" r="8"/>'+
        '<text x="'+tx+'" y="'+(top+12)+'" text-anchor="middle">'+label+'</text></g>';
    }).join('');
    const studyBand=pattern&&point?(()=>{
      const ending=bars.findIndex((r,i)=>i>selected&&(r[0].slice(0,10)!==point[0].slice(0,10)||r[0].slice(11,16)>=pattern.endLabel));
      const last=ending<0?bars.length-1:ending-1, start=x(selected)-step/2, width=Math.max(1,(last-selected+1)*step);
      return '<rect data-intraday-band="1" x="'+start+'" y="'+top+'" width="'+width+'" height="'+hh+'" fill="#a78bfa" fill-opacity=".18" pointer-events="none"/>';
    })():'';
    const overnightMarks=overnight?bars.map((r,i)=>{
      if(r[0].slice(11,16)!=='12:00'||overnight.shocks[r[0].slice(0,10)]!==true)return '';
      const px=x(i);
      return '<g data-overnight-mark="1" pointer-events="none"><path d="M'+px+' '+top+'V'+(h-bottom)+'" style="stroke:#d97706;stroke-width:1.5;stroke-dasharray:3 2"/><text x="'+(px+3)+'" y="'+(top+12)+'">#2</text></g>';
    }).join(''):'';
    host.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+axis+dates+studyBand+plot+overlays+events+overnightMarks+pin+'</svg>';
    const extra=host.parentElement.querySelector('.tech-panels');extra.replaceChildren();
    function mini(label,series,domain) {
      const values=series.flatMap(x=>x[0]).filter(Number.isFinite);if(!values.length)return;
      let [min,max]=domain||[Math.min(0,...values),Math.max(0,...values)];if(min===max)max+=1;
      const sy=n=>54-45*(n-min)/(max-min);
      const section=document.createElement('section'), head=document.createElement('strong');head.textContent=label;section.append(head);
      section.insertAdjacentHTML('beforeend','<svg viewBox="0 0 '+w+' 60" aria-hidden="true"><path class="cg" d="M'+left+' '+sy((min+max)/2)+'H'+(w-right)+'"/>'+series.map(([v,c])=>line(v,c,sy)).join('')+'</svg>');extra.append(section);
    }
    if(active.has('volume'))mini(text('거래량'),[[bars.map(r=>r[5]),'tech-line ma-20']]);
    if(active.has('rsi'))mini('RSI (14)',[[technical.rsi,'tech-line ma-5']],[0,100]);
    if(active.has('macd'))mini('MACD (12, 26, 9)',[[technical.macd,'tech-line ma-20'],[technical.signal,'tech-line ma-60']]);
    return [left,step,w];
  }
  // 표시 구간은 잘라도 지표는 그보다 앞선 이력을 포함해 계산한다.
  function analyzeWindow(history,start,count) {
    const model=window.RadarTechnical.analyze(history), end=start+count;
    const clip=x=>x.slice(start,end);
    return {...Object.fromEntries(Object.entries(model).filter(([k])=>k!=='averages').map(([k,v])=>[k,clip(v)])),
      averages:Object.fromEntries(Object.entries(model.averages).map(([k,v])=>[k,clip(v)]))};
  }
  function mount(scope, fallback) {
    const root=scope.querySelector('[data-chart]');
    if (!root || mounted.has(root)) return;
    const find=s=>root.querySelector(s);
    const key=root.dataset.chart, buttons=[...root.querySelectorAll('[data-period]')], meta=find('.candle-meta'), empty=find('.candle-empty'), graph=find('.candle-plot'),
      nav=find('.candle-nav'), slider=find('input[type=range]'), value=find('.candle-value'), source=find('.candle-source'),
      file=find('input[type=file]'), reset=find('.candle-reset'), error=find('.candle-error');
    const history=find('.candle-history'), historyMeta=find('.candle-history-meta'), older=find('[data-history="older"]'), newer=find('[data-history="newer"]'),
      loadState=find('.candle-load-state'), loadNote=find('.candle-load-note'), retry=find('.candle-retry');
    let model={}, period='daily', selected=0, page=0, series=[], clickGeom, loading=false, fault=null, technical;
    const checkboxes=[...root.querySelectorAll('[data-tech]')];
    const active=new Set(checkboxes.filter(c=>c.checked).map(c=>c.dataset.tech));
    const techNote=find('.tech-note'), eventBox=find('.chart-events');
    const eventRows=window.RadarStockEventTimeline?.list(key)||[];
    let eventMarks=[], selectedEventIndex=null;
    const eventToggleBox=find('[data-chart-event-toggles]');
    const eventPreferenceKey='mr:chart-event-overlays-v1';
    const eventEnabled={news:true,holdings:true};
    if(eventRows.length&&eventToggleBox){
      try{
        const saved=JSON.parse(localStorage.getItem(eventPreferenceKey));
        for(const k of Object.keys(eventEnabled))if(typeof saved?.[k]==='boolean')eventEnabled[k]=saved[k];
      }catch{}
      const categories=[['news',word('공식 뉴스 표시','Official news')],['holdings',word('기관 보유 공시 표시','Institutional disclosures')]];
      for(const [key,label] of categories){
        if(!eventRows.some(e=>e.category===key))continue;
        const button=document.createElement('button');button.type='button';button.textContent=label;
        button.dataset.eventOverlay=key;button.setAttribute('aria-pressed',String(eventEnabled[key]));
        button.addEventListener('click',()=>{
          eventEnabled[key]=!eventEnabled[key];
          button.setAttribute('aria-pressed',String(eventEnabled[key]));
          try{localStorage.setItem(eventPreferenceKey,JSON.stringify(eventEnabled));}catch{}
          if(series.length)selectedBar();
        });
        eventToggleBox.append(button);
      }
      eventToggleBox.hidden=!eventToggleBox.childElementCount;
    }
    function renderEvents(){
      if(!eventBox||!eventRows.length)return;
      eventBox.hidden=false;eventBox.replaceChildren();
      eventMarks=window.RadarStockEventTimeline.matches(eventRows,series,period);
      const node=(tag,t,parent)=>{
        const el=document.createElement(tag);el.textContent=t;parent.append(el);return el;
      };
      node('h4','종목에 연결된 이벤트 · 검증 샘플',eventBox);
      node('p',period==='daily'?'위 버튼으로 일봉의 번호 표시를 선택할 수 있습니다. 목록과 원문은 항상 남습니다.':
        '장중 시각이 확인되지 않은 이벤트입니다. 차트 표시는 일봉에서만 볼 수 있습니다.',eventBox);
      const list=node('ul','',eventBox);
      for(const e of eventMarks){
        const li=node('li','',list);
        li.dataset.chartEvent=e.id;
        const heading=node('strong',e.number+'. '+e.kind+' · '+e.title,li);
        heading.tabIndex=-1;
        node('div',e.date+' '+e.dateLabel+(e.period?' · '+e.period+' 보유 기준':'')+
          (e.index===null&&period==='daily'&&!loading?' · 표시할 일봉 없음':''),li);
        node('p',e.relation,li);
        const actions=node('div','',li);
        const link=node('a',e.sourceLabel,actions);
        link.href=e.source;link.target='_blank';link.rel='noopener noreferrer';
        if(e.dateSource){
          const a=node('a','보고서 공개일 원문',actions);a.href=e.dateSource;a.target='_blank';a.rel='noopener noreferrer';
        }
        if(e.index!==null){
          const b=node('button','일봉에서 보기',actions);
          b.type='button';b.dataset.eventJump=e.id;
          b.setAttribute('aria-label',e.title+' 일봉에서 보기');
          b.addEventListener('click',()=>{selected=e.index;selectedEventIndex=e.index;selectedBar();});
        }
      }
    }
    function highlightEvents(){
      if(!eventBox||!eventRows.length)return;
      for(const el of eventBox?.querySelectorAll('[data-chart-event]')||[]){
        const row=eventMarks.find(x=>x.id===el.dataset.chartEvent);
        el.classList.toggle('event-picked',row?.index!==null&&row?.index===selectedEventIndex);
      }
    }
    const patternPanel=find('[data-intraday-panel]'), patternButton=find('[data-intraday-toggle]'), patternControl=find('[data-intraday-control]');
    let patterns=null, patternOn=false, patternStudyId=null, patternStudy=null;
    const patternPref='mr:intraday-pattern-1';
    try{patternOn=localStorage.getItem(patternPref)==='1';}catch{}
    patternButton.setAttribute('aria-pressed',String(patternOn));
    patternButton.addEventListener('click',()=>{
      patternOn=!patternOn;
      patternButton.setAttribute('aria-pressed',String(patternOn));
      try{localStorage.setItem(patternPref,patternOn?'1':'0');}catch{}
      if(series.length)selectedBar();
    });
    function paintPattern(r, study){
      patternPanel.hidden=!(patterns&&patternOn&&r);
      if(patternPanel.hidden)return;
      const line=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
      const counts=x=>word('반등 '+x.up+' · 하락 '+x.down+' · 보합 '+x.flat+' (총 '+x.n+'건)',
        'Up '+x.up+' · Down '+x.down+' · Flat '+x.flat+' ('+x.n+' samples)');
      patternPanel.replaceChildren(line('h4',word('우리 지표 #1 · 장중 패턴','Our indicator #1 · Intraday pattern')));
      if(!study){
        patternPanel.append(line('p',word('이 시각은 봉 간격상 마감 동시호가와 분리해 비교할 수 없습니다.','This bar width cannot separate the closing auction here.')));
        return;
      }
      patternPanel.append(line('strong',study.startLabel+'–'+study.endLabel+' KST'),
        line('p',word('이전 거래일 같은 시간대 · ','Earlier sessions at this time · ')+counts(study.baseline)));
      if(study.comparable){
        const continuing=study.comparable[study.prior], reversing=study.comparable[study.prior==='up'?'down':'up'];
        const direction=study.prior==='up'?word('반등','up'):word('하락','down');
        const status=study.status==='insufficient'?word('표본 부족','Insufficient sample'):word('과거 관찰','Historical only');
        patternPanel.append(line('p',word('직전 '+study.run+'일 연속 '+direction+' 다음 · 지속 '+continuing+' · 반전 '+reversing+' · 보합 '+study.comparable.flat+' · '+status,
          'After '+study.run+' consecutive '+direction+' sessions · continued '+continuing+' · reversed '+reversing+' · flat '+study.comparable.flat+' · '+status)));
      }else{
        patternPanel.append(line('p',word('직전 2거래일 이상 같은 방향으로 연속한 기록이 없습니다.','No preceding streak of two or more sessions.')));
      }
      if(study.comparable)patternPanel.append(line('p',word('직전 연속 2회 미만 · ','Without a preceding streak · ')+counts(study.noStreak)));
      if(study.baseline.n<intradayPattern.MIN_SAMPLE)
        patternPanel.append(line('p',word('표본 부족 · 매매 신호 아님','Insufficient sample · not a trade signal')));
      else patternPanel.append(line('p',word('±0.25% 기준 · 과거 집계이며 매매 신호 아님','±0.25% thresholds · historical, not a trade signal')));
    }
    const overnightControl=find('[data-overnight-control]'), overnightButton=find('[data-overnight-toggle]'), overnightPanel=find('[data-overnight-panel]');
    const ovPref='mr:cross-market-pattern-2';
    let overnight=null, overnightOn=false;
    try{overnightOn=localStorage.getItem(ovPref)==='1';}catch{}
    overnightButton.setAttribute('aria-pressed',String(overnightOn));
    overnightButton.addEventListener('click',()=>{
      overnightOn=!overnightOn;
      overnightButton.setAttribute('aria-pressed',String(overnightOn));
      try{localStorage.setItem(ovPref,overnightOn?'1':'0');}catch{}
      if(series.length)selectedBar();
    });
    function paintOvernight(r){
      overnightPanel.hidden=!(overnight&&overnightOn&&r);
      if(overnightPanel.hidden)return;
      const line=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n;};
      const d=r[0].slice(0,10), at=r[0].slice(11,16);
      let status;
      if(d>overnight.until)status=word('선택일은 연구 자료 범위 밖입니다.','Selected session is outside the study window.');
      else if(at<'12:00')status=word('선택 시각에는 오전 조건 판정 전입니다.','Morning condition not yet known at selected time.');
      else if(overnight.shocks[d]===true)status=word('이 날 정오: 나스닥 급락 + 한국장 오전 상승 조건 충족','At noon: US shock and Korean morning rise both met.');
      else if(overnight.shocks[d]===false)status=word('이 날 정오: 나스닥 급락했지만 오전 상승 조건 미충족','At noon: US shock met, morning rise not met.');
      else status=word('선택일에 표시할 충족 사례가 없습니다.','No verified qualifying event for this session.');
      const counts=(x)=>word('총 '+x[0]+'일 · 오후 하락 '+x[1]+' · 상승 '+x[2]+' · 보합 '+x[3],
        x[0]+' sessions · PM down '+x[1]+' · up '+x[2]+' · flat '+x[3]);
      const source=line('a','FRED · NASDAQCOM');
      source.href='https://fred.stlouisfed.org/series/NASDAQCOM';source.target='_blank';source.rel='noopener noreferrer';
      const min=Math.min(overnight.all.pattern[0],overnight.all.baseline[0]);
      overnightPanel.replaceChildren(line('h4',word('우리 지표 #2 · 나스닥 급락 뒤 오전 반등','Our indicator #2 · Morning bounce after Nasdaq shock')),
        line('strong',status),
        line('p',word('나스닥 종가 −1.5% 이하 → 정오 전일 대비 +0.5% 이상 및 시가 상회 → 오후 12:00–15:00 비교','Nasdaq close ≤ −1.5%; noon ≥ +0.5% versus prior close and above open; compare 12:00–15:00.')),
        line('p',word('연구 집계 · '+overnight.until+'까지 · 선택 당시 수치가 아님','Research totals through '+overnight.until+' · not an as-of prediction.')),
        line('p',word('급락 뒤 오전 상승: ','Shock + morning rise: ')+counts(overnight.all.pattern)),
        line('p',word('급락 없이 오전 상승: ','No shock + morning rise: ')+counts(overnight.all.baseline)),
        line('p',word((min<30?'표본 부족 · ':'')+'수급·자금 이탈 미확인 · 매매 신호 아님',(min<30?'Insufficient sample · ':'')+'Flows unverified · not a trade signal.')),source);
    }
    let levels=[], prefixForStudy=[], startForStudy=0;
    function status(){
      const absent=[];
      for(const n of [20,55]) if(active.has('dc'+n)&&!technical?.channels[n].some(Boolean)) absent.push(word('돌파 채널','Breakout channel')+' '+n);
      for(const n of [5,20,60,120]) if(active.has(String(n))&&!technical?.averages[n].some(Number.isFinite)) absent.push('MA'+n);
      if(active.has('bb')&&!technical?.bb.some(Boolean))absent.push('Bollinger');
      if(active.has('rsi')&&!technical?.rsi.some(Number.isFinite))absent.push('RSI');
      if(active.has('macd')&&!technical?.signal.some(Number.isFinite))absent.push('MACD');
      if(active.has('volume')&&!series.some(b=>b[5]!=null))absent.push(text('거래량'));
      if(active.has('levels')&&!levels.length)absent.push(text('공개 참고 가격선'));
      const mark=levels.length&&active.has('levels')?levels.map((x,i)=>(i+1)+'. '+x.label+' '+fmt.format(x.value)+' ('+x.date+')').join(' · '):'';
      const channelNote=active.has('dc20')||active.has('dc55')?word(
        (period==='daily'?'터틀식 관찰용 · 직전 거래일 고가·저가':'분봉 참고용 · 직전 봉 고가·저가')+' · 매매 신호 아님',
        (period==='daily'?'Turtle-inspired · prior sessions’ highs and lows':'Intraday reference · prior bars’ highs and lows')+' · not a trade signal'):'';
      techNote.textContent=[channelNote,absent.length?text('원본 데이터 부족')+' · '+absent.join(', '):'',mark].filter(Boolean).join(' / ');
    }
    function selectedBar() {
      const r=series[selected];
      if(r?.[0]!==patternStudyId){patternStudyId=r?.[0];patternStudy=patterns?.(patternStudyId)??null;}
      const overlay=patternOn?patternStudy:null;
      clickGeom=draw(graph,series,selected,technical,active,levels,eventMarks.filter(e=>eventEnabled[e.category]),overlay,overnightOn?overnight:null);
      paintPattern(r,overlay);paintOvernight(r);
      highlightEvents();
      if (!r) return;
      slider.value=selected; slider.setAttribute('aria-valuetext',r[0].replace('T',' '));
      value.textContent=r[0].replace('T',' ')+'  ·  '+(r[1]==null?'':('시 '+fmt.format(r[1])+'  고 '+fmt.format(r[2])+'  저 '+fmt.format(r[3])+'  '))+'종 '+fmt.format(r[4])+(r[5]!=null?'  ·  거래량 '+fmt.format(r[5]):'');
    }
    function paint() {
      const local=imports.get(key);
      const daily=local?.daily.length?local.daily:(model.daily?.length?model.daily:(fallback?.daily||[]));
      const minFor=k=>local?.minute?.[k]||model.minute?.[k]||[];
      const full=period==='daily'?year(daily):minFor(period);
      const slice=period==='daily'?{bars:full,page:0,pages:1,total:full.length}:historyPage(full,page);
      page=slice.page;
      series=slice.bars;
      selectedEventIndex=null;renderEvents();
      history.hidden=slice.pages<=1;
      older.disabled=page>=slice.pages-1;
      newer.disabled=page===0;
      historyMeta.textContent=slice.pages>1?word(
        '최신부터 '+(page+1)+' / '+slice.pages+' 구간 · 전체 '+fmt.format(slice.total)+'개',
        'Window '+(page+1)+' of '+slice.pages+' from latest · '+fmt.format(slice.total)+' total'):'';
      loadState.hidden=!fault;
      retry.disabled=loading;
      loadNote.textContent=fault==='missing'?word('이 대상의 차트 파일이 아직 없습니다.','No full chart file is available for this instrument.'):
        (fault?word('차트 데이터를 불러오지 못했습니다.','The chart data could not be loaded.'):'');
      const eligible=period!=='daily'&&full.length&&/^(index-(KOSPI|KOSDAQ)|(?:stock|etf)-[A-Z0-9]{6})$/i.test(key)&&
        !local?.min5.length&&['KST','Asia/Seoul'].includes(model.zone)&&intradayPattern;
      patternControl.hidden=!eligible;
      overnight=eligible?(overnightStudy[key]||null):null;
      overnightControl.hidden=!overnight;
      overnightPanel.hidden=true;
      patternPanel.hidden=true;
      patternStudyId=null;patternStudy=null;
      patterns=eligible?intradayPattern.study(full,model.daily||[],Number(period)):null;
      const uncut=period==='daily'?daily:full;
      const start=series.length?uncut.length-(period==='daily'?0:page*PAGE_SIZE)-series.length:0;
      // 분석 대상은 선택 구간 마지막 봉까지. 이후 봉은 관찰값 계산에 입력하지 않는다.
      const prefix=uncut.slice(0,start+series.length);
      prefixForStudy=prefix; startForStudy=start;
      technical=analyzeWindow(prefix,start,series.length);
      technical.channels=Object.fromEntries([20,55].map(n=>[n,
        active.has('dc'+n)?window.RadarTechnical.channel(prefix,n).slice(start):[]]));
      levels=period==='daily'&&!local?.daily.length&&series.length?(fallback?.levels||[]):[];
      status();
      const imported=period==='daily'?Boolean(local?.daily.length):Boolean(local?.min5.length);
      const partial=period==='daily'&&!imported&&!model.daily?.length&&daily.length;
      const dataNote=series.length === 0 ? '' : [series[0][0].replace('T',' '),series.at(-1)[0].replace('T',' ')].join(' ~ ')+' · '+series.length+'개';
      meta.textContent=loading&&!series.length?'시세를 불러오는 중…':(dataNote||'조회 가능한 시세가 없습니다.');
      if (dataNote) meta.textContent+=(partial?' · 저장된 종가 일부':(period==='daily'&&series.every(r=>r[1]==null)?' · 종가선':''))+(period!=='daily'?(imported?' · 파일 시각':' · '+(model.zone||'')):'');
      buttons.forEach(b=>{
        const k=b.dataset.period;
        b.setAttribute('aria-pressed',String(k===period));
        b.disabled=k!=='daily'&&!minFor(k).length;
        b.title=b.disabled?'이 간격의 분봉 원본이 없습니다.':'';
      });
      graph.hidden=!series.length; nav.hidden=!series.length; empty.hidden=Boolean(series.length)||loading;
      empty.textContent='1년 일봉 원본이 연결되지 않았습니다. 아래에서 보유한 시세 CSV를 열 수 있습니다.';
      source.replaceChildren();
      if (series.length) {
        const name=imported?'내 CSV':(partial?'기존 사이트에 저장된 확정 종가':model.source);
        const note=imported?'현재 탭에서만 사용':(partial?'1년치 아님':'고정 스냅샷 · 실시간 아님');
        source.append(document.createTextNode('출처: '));
        if (!imported&&!partial&&model.url&&/^https:\/\//.test(model.url)) {
          const a=document.createElement('a'); a.href=model.url; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=name; source.append(a);
        } else source.append(document.createTextNode(name||'저장 데이터'));
        source.append(document.createTextNode(' · '+note+(!imported&&model.unit&&!partial?' · '+model.unit:'')));
      }
      if (buttons.slice(1).every(b=>b.disabled)) source.append(document.createTextNode((series.length?' / ':'')+(key==='metric-VIX'?'이 출처는 일봉만 제공':'분봉 원본 미연결')));
      reset.hidden=!local;
      if (!series.length) { graph.replaceChildren();find('.tech-panels').replaceChildren(); return; }
      slider.max=series.length-1; slider.disabled=series.length<2;
      selected=series.length-1; selectedBar();
    }
    checkboxes.forEach(c=>c.addEventListener('change',()=>{
      if(c.checked)active.add(c.dataset.tech);else active.delete(c.dataset.tech);
      if(/^dc(?:20|55)$/.test(c.dataset.tech)){
        const n=Number(c.dataset.tech.slice(2));
        technical.channels[n]=c.checked?window.RadarTechnical.channel(prefixForStudy,n).slice(startForStudy):[];
      }
      status();if(series.length)selectedBar();
    }));
    buttons.forEach(b=>b.addEventListener('click',()=>{period=b.dataset.period;page=0;paint();}));
    older.addEventListener('click',()=>{page++;paint();});
    newer.addEventListener('click',()=>{page=Math.max(0,page-1);paint();});
    retry.addEventListener('click',refresh);
    slider.addEventListener('input',()=>{selected=Number(slider.value);selectedEventIndex=null;selectedBar();});
    graph.addEventListener('pointerdown',ev=>{
      const mark=ev.target.closest?.('[data-event-index]');
      if(mark){
        const idx=Number(mark.dataset.eventIndex);
        selected=idx;selectedEventIndex=idx;selectedBar();
        const row=eventMarks.find(e=>e.index===idx);
        const label=eventBox?.querySelector('[data-chart-event="'+row?.id+'"] strong');
        label?.focus({preventScroll:true});
        return;
      }
      selectedEventIndex=null;
      const rect=graph.getBoundingClientRect();
      if (!clickGeom||!rect.width) return;
      const [l,s,w]=clickGeom;
      selected=Math.max(0,Math.min(series.length-1,Math.floor(((ev.clientX-rect.left)*w/rect.width-l)/s)));
      selectedBar();
    });
    let observer;
    if (window.ResizeObserver) {
      observer=new ResizeObserver(()=>{if (root.isConnected && series.length) selectedBar();});
      observer.observe(graph);
    }
    mounted.set(root,()=>observer?.disconnect());
    file.addEventListener('change',async()=>{
      const f=file.files[0]; if (!f) return;
      try {
        if(f.size>5*1024*1024) throw Error('5MB 이하의 CSV를 선택해 주세요.');
        const next=parse(await f.text()), prev=imports.get(key);
        const min5=next.min5.length ? next.min5 : (prev?.min5||[]);
        const rolled=min5.length ? Object.fromEntries(labels.slice(1).map(([k])=>[k,aggregate(min5,Number(k))])) : null;
        imports.set(key,{daily:next.daily.length?next.daily:(prev?.daily||[]),min5,minute:rolled});
        period=next.daily.length ? 'daily' : '5';page=0;
        error.textContent='파일을 읽었습니다.'; paint();
      } catch(e) {error.textContent=e.message;}
      finally {file.value='';}
    });
    reset.addEventListener('click',()=>{imports.delete(key);period='daily';page=0;error.textContent='';paint();});
    function refresh() {
      if (loading) return;
      loading=true;fault=null;paint();
      loadChart(key).then(result=>{
        if (!root.isConnected) return;
        if (result.model) model=result.model;
        fault=result.fault||null;
        loading=false;paint();
      });
    }
    refresh();
  }
  function unmount(scope) {scope?.querySelectorAll('[data-chart]').forEach(r=>mounted.get(r)?.());}
  window.RadarChart={html,mount,unmount,rows,parse,aggregate,year,importedDaily:key=>imports.get(key)?.daily||[]};
})();
