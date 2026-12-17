(function () {
  'use strict';
  const labels = [['daily','일봉 · 1년'], ['5','5분'], ['10','10분'], ['15','15분'], ['30','30분'], ['60','60분']];
  const text=k=>window.RadarLocale?.text(k)||k;
  const controls=[['5','MA5'],['20','MA20'],['60','MA60'],['120','MA120'],['bb','Bollinger (20, 2σ)'],['rsi','RSI (14)'],['macd','MACD'],['volume','거래량'],['levels','공개 참고 가격선'],['crosses','MA5/20 교차']];
  const PAGE_SIZE = 240;
  const intradayReviewMarkets = new Set(['index-KOSPI','index-KOSDAQ']);
  const intradayReviewStart = '2026-12-04'; // First date after the previously examined sample, not an approved holdout.
  const intradayReviewHours = [9,10,11,12,13];
  const intradayReviewMin = 30;
  const word=(ko,en)=>document.documentElement.lang.toLowerCase().startsWith('en')?en:ko;
  /* 개인용에서 공개용 문구('공개 가격 원본은 제공하지 않습니다')가 나오면 자료가 있는데도 없다고 읽힌다. */
  const buildTag=(typeof document!=='undefined'&&document.documentElement?.getAttribute?.('data-build'))||'';
  const publicBuild=buildTag==='public';
  // GitHub Pages may serve untagged public source HTML. Only an explicit private build may read private index data.
  const mayReadPrivateIndex=buildTag==='private';
  function historyPage(data, page) {
    const pages=Math.max(1,Math.ceil(data.length/PAGE_SIZE));
    const p=Math.min(pages-1,Math.max(0,page));
    const end=data.length-p*PAGE_SIZE;
    return {bars:data.slice(Math.max(0,end-PAGE_SIZE),end),page:p,pages,total:data.length};
  }
  function analyzeWindow(input, displayed) {
    const engine=window.RadarTechnical;
    if(!displayed.length)return engine.analyze([]);
    const start=input.findIndex(r=>r[0]===displayed[0][0]);
    const end=start+displayed.length;
    if(start<0||input[end-1]?.[0]!==displayed.at(-1)[0])return engine.analyze(displayed);
    const full=engine.analyze(end===input.length?input:input.slice(0,end));
    const cut=rows=>rows.slice(start,end);
    return {...full,averages:Object.fromEntries(Object.entries(full.averages).map(([k,v])=>[k,cut(v)])),
      bb:cut(full.bb),rsi:cut(full.rsi),macd:cut(full.macd),signal:cut(full.signal),crosses:cut(full.crosses)};
  }
  function loadChart(key) {
    if (requests.has(key)) return requests.get(key);
    // NQ/VIX raw bars are not distributed: use provider links and separate approved observations.
    if (key==='metric-NQ'||key==='metric-VIX') return Promise.resolve({fault:'missing'});
    /* 지수 일별 원본은 개인용 폴더에 먼저 두고(공개 화면에는 지수 포인트 원본을 싣지 않는다),
       없으면 기존 공개 차트 폴더를 본다. 다른 자산은 지금처럼 data/charts 하나만 본다. */
    /* 공개용은 지수 포인트 원본을 싣지 않는다 — 없는 파일을 부르지 않고 바로 '공개하지 않음'으로 간다
       (404 요청을 남기지 않아 콘솔에도 아무것도 찍히지 않는다). */
    const paths = /^index-/.test(key)
      ? (mayReadPrivateIndex ? ['data/private/charts/' + key + '.json', 'data/charts/' + key + '.json'] : [])
      : ['data/charts/' + key + '.json'];
    if (!paths.length) return Promise.resolve({ fault: 'missing' });
    const readOne = (i) => fetch(paths[i], { credentials: 'omit' }).then(async r => {
      if (!r.ok) {
        if (r.status === 404 && i + 1 < paths.length) return readOne(i + 1);
        return { fault: r.status === 404 ? 'missing' : 'failed' };
      }
      const raw = await r.json();
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { fault: 'failed' };
      const positivePrice = /^(stock|etf)-/.test(key);
      const daily = rows(raw.daily, false, positivePrice);
      const periods = Object.fromEntries(labels.slice(1).map(([k]) => [k, rows(raw.minute?.[k], true, positivePrice)]));
      if (!daily.length && !Object.values(periods).some(x => x.length)) return { fault: 'failed' };
      return { model: { ...raw, daily, minute: periods,
        intradayReview: intradayReviewMarkets.has(key) ? reviewIntradayCoverage(raw) : null } };
    });
    const req = readOne(0).catch(() => ({ fault: 'failed' })).then(result => {
      if (result.fault && requests.get(key) === req) requests.delete(key);
      return result;
    });
    requests.set(key, req);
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
  // Coverage only. Use untouched public OHLCV so duplicate or invalid bars cannot become a complete window.
  // Do not run the trading-pattern evaluation or convert candidate dates into independent sample.
  function reviewIntradayCoverage(raw) {
    const rows60=raw?.minute?.['60'];
    if (!Array.isArray(rows60) || !['KST','Asia/Seoul'].includes(raw?.zone)) return null;
    const observed=new Map(), invalid=new Set();
    for(const r of rows60){
      if(!Array.isArray(r)||typeof r[0]!=='string')return null;
      const stamp=r[0].length===19&&r[0].endsWith(':00')?r[0].slice(0,16):r[0];
      if(!minute.test(stamp)||!Number.isFinite(time(stamp)))return null;
      const d=stamp.slice(0,10), hour=Number(stamp.slice(11,13)), mins=Number(stamp.slice(14,16));
      if(!observed.has(d))observed.set(d,new Set());
      if(hour<9 || hour>=14 || (hour===13 && mins!==0))continue;
      const seen=observed.get(d);
      const [o,h,l,c]=r.slice(1,5);
      if(mins!==0 || seen.has(hour) || ![o,h,l,c].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0)
        || l>Math.min(o,c) || h<Math.max(o,c)) { invalid.add(d);continue; }
      seen.add(hour);
    }
    const dates=[...observed.keys()].sort();
    const complete=dates.filter(d=>!invalid.has(d)&&intradayReviewHours.every(hour=>observed.get(d).has(hour)));
    return {first:dates[0]||null,last:dates.at(-1)||null,observed:dates.length,complete:complete.length,
      incomplete:dates.length-complete.length,candidates:complete.filter(d=>d>=intradayReviewStart).length};
  }
  function intradayReviewPanel(key) {
    if(!intradayReviewMarkets.has(key))return '';
    return '<details class="tech-controls candle-intraday-review"><summary>'+word('장중 패턴 검증','Intraday pattern validation')+'</summary>'+
      '<p class="candle-intraday-review-status" role="status"></p><p class="candle-intraday-review-coverage"></p>'+
      '<p>'+word('봉 시작 시각 기준 60분봉 5개 · KST 09:00~14:00 정규장 일부만 비교합니다. 장전·장후·동시호가는 제외합니다.',
        'Five start-labeled 60-minute bars, 09:00–14:00 KST in the regular session only. No premarket, after-hours, or closing auction.')+'</p>'+
      '<p>'+word('패턴 검증은 가격 봉만 사용합니다. 이동평균 등 워밍업이 필요한 보조지표는 포함하지 않습니다. 거래소 달력과 충분한 독립 표본을 확인하기 전에는 차트에 마커를 표시하지 않습니다.',
        'This check uses price bars only, with no moving-average or other indicator warm-up. No chart markers appear before the exchange calendar and sufficient independent data are verified.')+'</p>'+
      '<p>'+word('데이터 검증 정보이며 매매 추천이 아닙니다.','This is data validation, not a trading recommendation.')+'</p></details>';
  }
  function rows(raw, intraday, positivePrice=false) {
    const out = new Map();
    (Array.isArray(raw)?raw:[]).forEach(r => {
      if (!Array.isArray(r) || !Number.isFinite(time(r[0])) || (intraday ? !minute.test(r[0]) : !day.test(r[0]))) return;
      const n = v => v == null || String(v).trim() === '' ? null : Number(v);
      let [o,h,l,c,v] = r.slice(1,6).map(n);
      if (!Number.isFinite(c)) return;
      if (positivePrice&&[o,h,l,c].some(x=>x!=null&&x<=0)) return;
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
  const officialMissingSource=Object.freeze({
    'stock-NVDA': ['https://investor.nvidia.com/stock-info/historical-price-lookup/default.aspx','NVIDIA 공식 과거 주가 조회','NVIDIA historic price lookup'],
    'stock-011810': ['https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261015800819','STX 거래소 공시 보기','View STX exchange filing'],
    'etf-0239Z0': ['https://www.plusetf.co.kr/product/detail?n=006410','운용사 일자별 시장가격·기준가 보기','View issuer market closes and NAV']
  });
  const externalPriceSymbols=Object.freeze({
    'stock-NVDA':'NASDAQ:NVDA',
    'metric-NQ':'CME_MINI:NQ1!',
    'metric-ES':'CME_MINI:ES1!',
    'metric-VIX':'CBOE:VIX',
    'metric-USDKRW':'FX_IDC:USDKRW',
    'metric-EURUSD':'FX:EURUSD',
    'metric-SPX':'SP:SPX'
  });
  // Only symbols verified to render in the official widget. Direct links remain available for blocked symbols.
  const embeddablePriceKeys=new Set(['stock-NVDA','metric-USDKRW','metric-EURUSD']);
  const externalMetric = code => Object.hasOwn(externalPriceSymbols,'metric-'+code);
  const tvUrl = identifier => 'https://www.tradingview.com/symbols/'+encodeURIComponent(identifier.replace(':','-'))+'/';
  const koreanIndexQuotes=Object.freeze({
    KOSPI:Object.freeze({yahoo:'^KS11',tradingView:'KRX:KOSPI'}),
    KOSDAQ:Object.freeze({yahoo:'^KQ11',tradingView:'KRX:KOSDAQ'})
  });
  function quoteLinks(kind, code, market) {
    if(kind==='index'){
      if(!Object.hasOwn(koreanIndexQuotes,code))return [];
      const provider=koreanIndexQuotes[code];
      return [
        ['Npay 증권 / Naver','https://stock.naver.com/domestic/index/'+encodeURIComponent(code)+'/price'],
        ['Yahoo Finance','https://finance.yahoo.com/quote/'+encodeURIComponent(provider.yahoo)+'/'],
        ['TradingView',tvUrl(provider.tradingView)]
      ];
    }
    if(kind!=='stock'&&kind!=='etf')return [];
    const domestic = /^(?:[0-9]{6}|[0-9]{4}[A-Z][0-9])$/.test(code);
    const knownMarket=typeof market==='string'?market.trim().toUpperCase():'';
    const result=[];
    if(domestic){
      result.push(['Npay 증권 / Naver','https://finance.naver.com/item/main.naver?code='+encodeURIComponent(code)]);
      const suffix=knownMarket==='KOSDAQ'?'.KQ':knownMarket==='KOSPI'||kind==='etf'?'.KS':'';
      if(suffix)result.push(['Yahoo Finance','https://finance.yahoo.com/quote/'+encodeURIComponent(code+suffix)+'/']);
      result.push(['TradingView',tvUrl('KRX:'+code)]);
    }else if(/^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z]{1,3})?$/.test(code)){
      const tick=code.replace('.','-');
      result.push(['Yahoo Finance','https://finance.yahoo.com/quote/'+encodeURIComponent(tick)+'/']);
      result.push(['TradingView',tvUrl(externalPriceSymbols[kind+'-'+code]||tick)]);
    }
    return result;
  }
  function quoteLinksPanel(kind, code, market){
    const links=quoteLinks(kind,code,market);
    if(!links.length)return '';
    return '<nav class="candle-quote-links" aria-label="'+word('외부 시세 제공처','External quote providers')+'">'+
      '<p class="candle-quote-note">'+word('새 탭에서 열립니다. 제공처별로 시세 지연 또는 미지원이 있을 수 있습니다.','Opens in a new tab. Quotes may be delayed or unavailable at individual providers.')+'</p><div class="candle-periods">'+
      links.map(([label,url])=>'<a class="obj-action" href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join('')+
      '</div></nav>';
  }
  function externalPricePanel(key) {
    if(!Object.hasOwn(externalPriceSymbols,key))return '';
    const symbol=externalPriceSymbols[key];
    if(!embeddablePriceKeys.has(key))return '<p class="candle-index-source-link"><a target="_blank" rel="noopener noreferrer" href="'+tvUrl(symbol)+'">'+
      word('TradingView에서 차트 보기','View chart on TradingView')+'</a> · '+
      word('이 종목은 외부 임베드에서 제공되지 않습니다. 제공처에서 직접 열립니다.',
        'This symbol is not available in the external embed. It opens directly on the provider site.')+'</p>';
    return '<section class="candle-provider"'+(key.startsWith('metric-')?'':' hidden')+' aria-label="TradingView"><h4>'+word('가격 차트 · TradingView','Price chart · TradingView')+'</h4>'+
      '<p>'+word('버튼을 누르면 외부 차트를 불러옵니다. 데이터는 지연될 수 있으며, 개인 입력은 전송하지 않습니다.',
        'Load the external chart on request. Quotes may be delayed; your inputs are not sent.')+'</p>'+
      '<button type="button" class="candle-provider-load">'+word('실제 가격 차트 불러오기','Load price chart')+'</button>'+
      '<div class="candle-provider-view"></div><p><a href="'+tvUrl(symbol)+'" target="_blank" rel="noopener noreferrer">'+symbol+' · TradingView</a></p></section>';
  }
  const macroReleases = [
  [
    "ecb",
    "2026-12-02T09:00:00Z",
    "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr261202~8d3afd2a05.en.html",
    "ECB 디지털 유로 진행 보고",
    "ECB digital euro update"
  ],
  [
    "ecb",
    "2026-11-27T09:00:00Z",
    "https://www.ecb.europa.eu/press/pr/date/2026/html/ecb.pr261127~2e53af695e.en.html",
    "ECB 소비자 기대 조사 결과",
    "ECB consumer expectations survey"
  ],
  [
    "fed",
    "2026-11-24T19:00:00Z",
    "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261124a.htm",
    "연준 재할인율 회의록",
    "Fed discount-rate minutes"
  ],
  [
    "fed",
    "2026-11-18T19:00:00Z",
    "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261118a.htm",
    "10월 FOMC 의사록 공개",
    "October FOMC minutes"
  ],
  [
    "fed",
    "2026-10-28T18:00:00Z",
    "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261028a.htm",
    "10월 FOMC 성명 발표",
    "October FOMC statement"
  ]
];
  // NBIM publishes holdings snapshots, not a trade feed. No guessed intraday timestamp.
  const verifiedNbimHoldings = new Set(['stock-005930','stock-000660']);
  function pensionSnapshotPanel(key) {
    if (!verifiedNbimHoldings.has(key)) return '';
    return '<details class="candle-pension-snapshot"><summary>'+word('공식 연기금 보유 공시','Official pension-fund holdings')+
      '</summary><p>NBIM · '+word('2026년 상반기','2026 first half')+
      ' · '+word('보유 기준일','Holdings as of')+' <time datetime="2026-06-30">2026-06-30</time>'+
      ' · '+word('공개일(시각 미확인)','Published date (time not verified)')+' <time datetime="2026-08-12">2026-08-12</time></p>'+
      '<p>'+word('보유 현황으로, 매수·매도일이 아닙니다.','A holdings snapshot, not a purchase or sale date.')+'</p>'+
      '<p><a href="https://www.nbim.no/en/investments/all-investments/" target="_blank" rel="noopener noreferrer">'+word('NBIM 공식 보유 목록','Official NBIM holdings')+'</a>'+
      ' · <a href="https://www.nbim.no/en/news-and-insights/reports/2026/half-year-report-2026/" target="_blank" rel="noopener noreferrer">'+word('NBIM 공식 반기 보고서','Official NBIM half-year report')+'</a></p></details>';
  }
  function macroPanel(key) {
    // The two verified holdings cards may show the same market-wide policy
    // context as the index charts; these releases are not company filings.
    if(!['metric-NQ','metric-VIX'].includes(key)&&!verifiedNbimHoldings.has(key))return '';
    const stamp=new Intl.DateTimeFormat(word('ko-KR','en-GB'),{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const rows=macroReleases.map(([source,utc,url,ko,en])=>{
      const provider=source==='fed'?word('미 연준','US Federal Reserve'):'ECB';
      return '<li><time datetime="'+utc+'">'+stamp.format(new Date(utc))+' KST</time> · '+provider+
        ' · <a href="'+url+'" target="_blank" rel="noopener noreferrer">'+word(ko,en)+'</a></li>';
    }).join('');
    return '<details class="candle-macro-context"><summary>'+word('공식 발표 시각 · 시장 참고','Official release times · market context')+
      '</summary><p>'+word('공식 RSS의 게시 시각을 한국 시간으로 표시합니다. 선별한 과거 발표이며 해당 종목의 공시나 가격 변동 원인을 뜻하지 않습니다.','Korea time from the official RSS release timestamp. Selected historical items, not instrument filings or evidence of a price move.')+'</p><ul>'+rows+'</ul></details>';
  }
  let officialIndex=null;
  function disclosures() {
    if(!officialIndex)officialIndex=fetch('data/official-disclosures.json',{credentials:'omit',cache:'no-cache',redirect:'error'})
      .then(r=>{if(!r.ok)throw Error('disclosure index unavailable');return r.text();})
      .then(raw=>{if(raw.length>1000000)throw Error('disclosure index limit');const v=JSON.parse(raw);
        if(v.schema!=='official_disclosures/v1'||!v.by_security||Array.isArray(v.by_security))throw Error('disclosure schema');
        return v.by_security;}).catch(()=>{officialIndex=null;return null;});
    return officialIndex;
  }
  // 종목별 공시 원문 링크(DART 접수번호 기준). 종목당 건수가 많아 종목 파일로 나눠 읽고,
  // 어떤 종목에 자료가 있는지는 작은 index.json 으로 먼저 확인한다(없는 종목은 404를 만들지 않는다).
  const issuerFiles=new Map();
  let disclosureMap=null;
  function disclosureIndex() {
    if(!disclosureMap)disclosureMap=fetch('data/disclosures/index.json',{credentials:'omit',cache:'no-cache',redirect:'error'})
      .then(r=>{if(!r.ok)throw Error('disclosure index unavailable');return r.text();})
      .then(raw=>{if(raw.length>400000)throw Error('disclosure index limit');const v=JSON.parse(raw);
        if(v.schema!=='dart_chart_links_index/v1'||!v.by_code||Array.isArray(v.by_code))throw Error('disclosure index schema');
        return v.by_code;}).catch(()=>{disclosureMap=null;return null;});
    return disclosureMap;
  }
  function issuerFile(key) {
    if(issuerFiles.has(key))return issuerFiles.get(key);
    const m=/^[a-z]+-([0-9][A-Z0-9]{5})$/i.exec(key);
    const req=!m?Promise.resolve(null):disclosureIndex().then(map=>{
      const code=m[1].toUpperCase();
      if(!map||!Object.prototype.hasOwnProperty.call(map,code))return null;
      return fetch('data/disclosures/'+code+'.json',{credentials:'omit',cache:'no-cache',redirect:'error'})
        .then(r=>{if(!r.ok)return null;return r.text();})
        .then(raw=>{if(raw==null||raw.length>1500000)return null;const v=JSON.parse(raw);
          if(v.schema!=='dart_chart_links/v1'||!Array.isArray(v.events))return null;
          return v.events;})
        .catch(()=>null);
    }).catch(()=>null);
    issuerFiles.set(key,req);
    return req;
  }
  function generalIssuerPanel(key) {
    const m=/^(stock|etf)-([A-Z0-9]+)$/i.exec(key);if(!m)return '';
    const kr=/^[0-9][A-Z0-9]{5}$/i.test(m[2]);
    const source=kr?'https://dart.fss.or.kr/dsab002/main.do':'https://www.sec.gov/edgar/search/';
    return '<details class="candle-issuer-disclosures'+(key==='stock-IBM'?' candle-issuer-context':'')+'"><summary>'+word('공식 발표·공시','Official releases and filings')+'</summary>'+
      '<p class="candle-issuer-state">'+word('공식 기록을 확인하는 중입니다.','Checking verified official items.')+'</p><ul class="candle-issuer-items"></ul>'+
      '<p class="candle-issuer-status" role="status"></p>'+
      '<p><a href="'+source+'" target="_blank" rel="noopener noreferrer">'+(kr?word('DART 공식 공시 검색','Search DART filings'):word('SEC EDGAR 공식 공시 검색','Search SEC EDGAR filings'))+'</a></p></details>';
  }
  function eventValid(e) {
    if(!e||typeof e.url!=='string'||typeof e.utc!=='string'||typeof e.ko!=='string'||typeof e.en!=='string'||
       e.ko.length>200||e.en.length>200||!e.utc.endsWith('Z')||!Number.isFinite(new Date(e.utc).valueOf()))return false;
    let u;try{u=new URL(e.url);}catch{return false;}
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return false;
    if(e.time_kind==='dart_rss')return u.hostname==='dart.fss.or.kr'&&u.pathname==='/dsaf001/main.do'&&/^\?rcpNo=\d{14}$/.test(u.search);
    if(e.time_kind==='dart_date')return u.hostname==='dart.fss.or.kr'&&u.pathname==='/dsaf001/main.do'&&/^\?rcpNo=\d{14}$/.test(u.search)&&/^\d{4}-\d{2}-\d{2}T00:00:00Z$/.test(e.utc);
    if(e.time_kind==='edgar_accepted')return u.hostname==='www.sec.gov'&&!u.search&&/^\/Archives\/edgar\/data\/\d+\/\d{18}\/[A-Za-z0-9._-]+[.]htm$/.test(u.pathname);
    if(e.time_kind==='issuer_rss')return u.hostname==='newsroom.ibm.com'&&!u.search&&/^\/\d{4}-\d{2}-\d{2}-/.test(u.pathname);
    return false;
  }
  function mountIssuerReferences(root,key,onVerified) {
    const panel=root.querySelector('.candle-issuer-disclosures');if(!panel)return;
    const state=panel.querySelector('.candle-issuer-state'), list=panel.querySelector('.candle-issuer-items');
    if(!state||!list)return;
    const stamp=new Intl.DateTimeFormat(word('ko-KR','en-GB'),{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const labels={
      dart_rss:word('DART 회사별 RSS 시각','DART company feed time'),
      dart_date:word('DART 접수일 · 시각 미확인','DART filing date · time not verified'),
      edgar_accepted:word('SEC EDGAR 접수 시각 · 최초 공개 시각 아님','SEC EDGAR acceptance time · not first publication'),
      issuer_rss:word('발행사 공식 RSS 게시 시각','Issuer official RSS publication time')};
    issuerFile(key).then(own=>{
      if(own&&own.length)return {rows:own,total:own.length,scope:'issuer'};
      return disclosures().then(index=>{
        if(!index)return {error:true};
        const rows=Object.prototype.hasOwnProperty.call(index,key)&&Array.isArray(index[key])?index[key]:[];
        return {rows,total:rows.length,scope:'index'};
      });
    }).then(res=>{
      if(!root.isConnected)return;
      if(res.error){state.textContent=word('공식 기록 목록을 불러오지 못했습니다.','The official reference index could not be loaded.');return;}
      const found=res.rows.slice(0,20).filter(eventValid);
      state.textContent=found.length?word('시각 종류를 구분합니다. 공시와 발표는 가격 변동의 원인을 뜻하지 않습니다.','Time types are distinct. These records do not establish trading causes.')
        +(res.total>found.length?word(' 이 종목 공시 '+res.total+'건 중 최근 '+found.length+'건을 보여 줍니다.',' Showing the latest '+found.length+' of '+res.total+' filings for this instrument.'):''):
        word('이 차트에 연결 검증된 발표·공시는 아직 없습니다. 공시 자체가 없다는 뜻은 아닙니다.','No item has been verified for this chart yet. Filings may still exist.');
      onVerified(found);
      for(const row of found){
        const li=document.createElement('li'), time=document.createElement('time'), link=document.createElement('a');
        time.dateTime=row.utc;
        time.textContent=row.time_kind==='dart_date'?row.utc.slice(0,10)+word(' (접수일)',' (filing date)'):stamp.format(new Date(row.utc))+' KST';
        link.className='candle-filing-link';
        link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=word(row.ko,row.en);
        li.append(time,' · '+labels[row.time_kind]+' · ',link);
        if(row.time_kind==='issuer_rss'){
          if(typeof row.trading_day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(row.trading_day)){
            const jump=document.createElement('button');jump.type='button';jump.dataset.issuerDate=row.trading_day;
            jump.textContent=word('해당 거래일 일봉 보기','Show that trading day');li.append(' · ',jump);
          }else li.append(' · '+word('정규장 일봉에 연결하지 않음','Not linked to a regular-session daily candle'));
        }
        list.append(li);
      }
    });
  }
  const eventKey='radar-event-view-v1';
  function eventControls(key) {
    if(!window.RadarStockEventTimeline||!(/^(stock|etf|index)-/.test(key)))return '';
    return '<details class="candle-stock-events" open><summary>'+word('일봉 라벨 · 공시와 매매기법 관찰','Daily labels · Official events and strategy observations')+'</summary><div>'+
      [['news',word('공식 뉴스 마커','Official news markers')],['holdings',word('기관 보유 마커','Institutional holdings markers')],['dividends',word('배당락','Ex-dividend')],['strategy',word('직전 20거래일 고가 돌파 관찰','Prior 20-session high breakout observation')]].map(([kind,name])=>
        '<label><input type="checkbox" data-stock-event-filter="'+kind+'"'+(kind==='strategy'?'':' checked')+'> '+name+'</label>').join(' · ')+
      '</div><p>'+word('번호는 해당 날짜 일봉이 확인된 경우에만 표시합니다. 기관 자료의 보유 기준일과 보고서 공개일은 다르며, 거래일이 아닙니다.',
      'Markers require an exact daily candle. The holdings date and report date are distinct; neither is a transaction date.')+'</p><ol class="candle-stock-event-items"></ol><p class="candle-strategy-status"></p><p class="candle-stock-event-status" role="status"></p></details>';
  }
  function html(kind, code, market) {
    const key = kind + '-' + String(code);
    if (!/^(stock|etf|index|metric)-[A-Z0-9]+$/i.test(key)) return '';
    const reference=officialMissingSource[key];
    const sourceLink=reference?'<p class="candle-official-source" hidden><a href="'+reference[0]+'" target="_blank" rel="noopener noreferrer">'+word(reference[1],reference[2])+'</a></p>':'';
    return '<section id="sec-chart" class="card d-card wide candle-box" data-chart="'+key+'" aria-label="가격 차트">'+
      '<div class="candle-top"><div><h3>가격 차트</h3><p class="candle-meta">데이터 불러오는 중…</p></div>'+
      '<div class="candle-periods" role="group" aria-label="봉 간격">'+labels.map(([k,l])=>'<button type="button" data-period="'+k+'" aria-pressed="'+(k==='daily')+'">'+text(l)+'</button>').join('')+'</div><p class="candle-interval-note" hidden></p></div>'+
      '<details class="tech-controls"><summary>'+text('기술분석 오버레이')+'</summary><div>'+controls.map(([k,l])=>'<label><input type="checkbox" data-tech="'+k+'"'+(['20','60'].includes(k)?' checked':'')+'>'+text(l)+'</label>').join('')+'</div><p class="tech-note"></p></details>'+
      '<div class="candle-history" hidden><div class="candle-periods" role="group" aria-label="'+word('분봉 기간 이동','Intraday history')+'">'+
      '<button type="button" data-history="older">'+word('이전 구간','Older')+'</button>'+
      '<button type="button" data-history="newer">'+word('다음 구간','Newer')+'</button></div><p class="candle-history-meta" role="status"></p></div>'+
      '<div class="candle-plot" aria-label="가격 그래프" hidden></div><p class="candle-empty" role="status" hidden></p>'+
      '<div class="candle-load-state" hidden><p class="candle-load-note" role="status"></p>'+sourceLink+'<div class="candle-periods"><button type="button" class="candle-retry">'+word('다시 불러오기','Retry')+'</button></div></div>'+
      '<div class="tech-panels"></div><div class="candle-nav" hidden><label>봉 선택 <input type="range" min="0" value="0" aria-label="날짜 또는 시각으로 이동"></label><p class="candle-value"></p></div>'+
      quoteLinksPanel(kind,String(code),market)+externalPricePanel(key)+'<p class="candle-source"></p>'+intradayReviewPanel(key)+macroPanel(key)+pensionSnapshotPanel(key)+eventControls(key)+generalIssuerPanel(key)+'<details class="candle-import"><summary>내 시세 CSV 불러오기</summary>'+
      '<p>일봉: <code>date,open,high,low,close,volume</code> (날짜 YYYY-MM-DD). 종가만 있으면 <code>date,close</code>.</p>'+
      '<p>분봉: 같은 OHLC 헤더에 YYYY-MM-DD HH:mm 형식으로 5분봉을 넣어 주세요. 거래량 열은 선택입니다. '+ 
      '분봉은 파일의 시각을 그대로 표시하고, 빠진 5분봉이 있으면 상위 봉을 만들지 않습니다. 파일은 업로드되지 않고 현재 탭에서만 사용됩니다.</p>'+
      '<label class="candle-file">CSV 파일 선택<input type="file" accept=".csv,text/csv"></label>'+
      '<button type="button" class="candle-reset" hidden>기본 데이터로 되돌리기</button><p class="candle-error" role="status"></p></details></section>';
  }
  function draw(host, bars, selected, technical, active, levels) {
    if (!bars.length) return;
    const w=Math.max(235,Math.floor(host.clientWidth||360)), h=235, left=8, right=w>480?76:63, top=12, bottom=31;
    const ww=w-right-left, hh=h-top-bottom;
    const nums=bars.flatMap(r=>[r[2]??r[4],r[3]??r[4]]);
    if(active.has('bb')) for(const b of technical.bb) if(b) nums.push(...b);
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
    if(active.has('levels')) levels.forEach((l,i)=>{overlays+='<path class="tech-line tech-level" d="M'+left+' '+y(l.value)+'H'+(w-right)+'"/><text x="'+left+'" y="'+(y(l.value)-3)+'">'+(i+1)+'</text>';});
    if(active.has('crosses')) technical.crosses.forEach((t,i)=>{if(t) overlays+='<circle class="cross-'+t+'" cx="'+x(i)+'" cy="'+y(bars[i][4])+'" r="3"/>';});
    host.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+axis+dates+plot+overlays+pin+'</svg>';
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
  function mount(scope, fallback) {
    const root=scope.querySelector('[data-chart]');
    if (!root || mounted.has(root)) return;
    const find=s=>root.querySelector(s);
    const key=root.dataset.chart, buttons=[...root.querySelectorAll('[data-period]')], meta=find('.candle-meta'), empty=find('.candle-empty'), graph=find('.candle-plot'),
      nav=find('.candle-nav'), slider=find('input[type=range]'), value=find('.candle-value'), source=find('.candle-source'),
      file=find('input[type=file]'), reset=find('.candle-reset'), error=find('.candle-error');
    const history=find('.candle-history'), historyMeta=find('.candle-history-meta'), older=find('[data-history="older"]'), newer=find('[data-history="newer"]'),
      loadState=find('.candle-load-state'), loadNote=find('.candle-load-note'), retry=find('.candle-retry');
    const issuerPanel=find('.candle-issuer-disclosures'), intervalGroup=find('.candle-top .candle-periods'), techControls=find('.tech-controls');
    let openedDisclosureFallback=false;
    let model={}, period='daily', selected=0, page=0, series=[], clickGeom, loading=false, fault=null, technical;
    const checkboxes=[...root.querySelectorAll('[data-tech]')];
    const active=new Set(checkboxes.filter(c=>c.checked).map(c=>c.dataset.tech));
    const techNote=find('.tech-note');
    const provider=find('.candle-provider'), providerButton=provider?.querySelector?.('button'), providerView=provider?.querySelector?.('.candle-provider-view');
    providerButton?.addEventListener('click',()=>{
      const active=providerView.querySelector('iframe');
      if(active){active.remove();providerButton.textContent=word('실제 가격 차트 불러오기','Load price chart');return;}
      const frame=document.createElement('iframe');
      frame.title=word('TradingView 가격 차트','TradingView price chart');
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups');
      frame.referrerPolicy='no-referrer';
      // Only the verified external symbol goes to the provider. Never send page state, uploads or holdings.
      const symbol=externalPriceSymbols[key];
      frame.src='https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale='+word('kr','en')+'#'+encodeURIComponent(JSON.stringify({
        symbol,interval:'D',autosize:true,timezone:'America/New_York',
        theme:'light',style:'1',allow_symbol_change:false,hide_side_toolbar:true,withdateranges:true,
        save_image:false,locale:word('kr','en')
      }));
      providerView.append(frame);providerButton.textContent=word('외부 차트 닫기','Close external chart');
    });
    const existingEvents=window.RadarStockEventTimeline?.list(key)||[];
    let verifiedEvents=existingEvents;
    const eventPanel=window.RadarStockEventTimeline?find('.candle-stock-events'):null;
    const eventFilters=eventPanel?[...eventPanel.querySelectorAll('[data-stock-event-filter]')]:[];
    let eventPrefs={};
    try{eventPrefs=JSON.parse(localStorage.getItem(eventKey)||'{}')||{};}catch{}
    for(const control of eventFilters){
      const category=control.dataset.stockEventFilter;
      control.checked=category==="strategy"?eventPrefs.strategy===true:eventPrefs[category]!==false;
      control.addEventListener('change',()=>{
        eventPrefs[category]=control.checked;
        try{localStorage.setItem(eventKey,JSON.stringify(eventPrefs));}catch{}
        if(series.length)selectedBar();
      });
    }
    function renderEventList(){
      const list=eventPanel?.querySelector('ol');if(!list)return;
      list.replaceChildren();
      const insertLink=(li,href,label)=>{
        const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;li.append(' · ',a);
      };
      for(const row of verifiedEvents){
        const li=document.createElement('li');
        if(row.utc){
          const time=document.createElement('time');
          time.dateTime=row.utc;time.textContent=row.utc.replace('T',' ').replace('Z',' UTC');
          li.append(word(row.ko,row.en)+' · ',time,' · '+word('공식 RSS 게시 시각 · 거래일','Official RSS publication time · trading date')+' '+row.date);
          insertLink(li,row.source,word('발행사 원문','Issuer original'));
        }else{
          li.append(row.title+' · '+row.dateLabel+' '+row.date+(row.period?' · 보유 기준 '+row.period:''));
          insertLink(li,row.source,row.sourceLabel);
        }
        if(row.dateSource)insertLink(li,row.dateSource,'공개일 원문');
        const b=document.createElement('button');b.type='button';b.dataset.issuerDate=row.date;
        b.textContent='일봉에서 보기';li.append(' · ',b);
        list.append(li);
      }
    }
    renderEventList();
    let levels=[];
    function status(){
      const absent=[];
      for(const n of [5,20,60,120]) if(active.has(String(n))&&!technical.averages[n].some(Number.isFinite)) absent.push('MA'+n);
      if(active.has('bb')&&!technical.bb.some(Boolean))absent.push('Bollinger');
      if(active.has('rsi')&&!technical.rsi.some(Number.isFinite))absent.push('RSI');
      if(active.has('macd')&&!technical.signal.some(Number.isFinite))absent.push('MACD');
      if(active.has('volume')&&!series.some(b=>b[5]!=null))absent.push(text('거래량'));
      if(active.has('levels')&&!levels.length)absent.push(text('공개 참고 가격선'));
      const mark=levels.length&&active.has('levels')?levels.map((x,i)=>(i+1)+'. '+x.label+' '+fmt.format(x.value)+' ('+x.date+')').join(' · '):'';
      techNote.textContent=[absent.length?text('원본 데이터 부족')+' · '+absent.join(', '):'',mark].filter(Boolean).join(' / ');
    }
    function selectedBar() {
      const r=series[selected];
      clickGeom=draw(graph,series,selected,technical,active,levels);
      if(period==='daily'&&clickGeom&&verifiedEvents.length){
        const [left,step]=clickGeom, svg=graph.querySelector('svg'), ns='http://www.w3.org/2000/svg';
        const hits=window.RadarStockEventTimeline.matches(verifiedEvents,series,period)
          .filter(event=>event.index!==null&&eventPrefs[event.category]!==false);
        for(const event of hits){
          const t=document.createElementNS(ns,'text');
          t.setAttribute('x',String(left+(event.index+.5)*step));t.setAttribute('y',event.category==='holdings'?'29':event.category==='dividends'?'43':'15');
          t.setAttribute('text-anchor','middle');t.setAttribute('class','chart-verified-event chart-verified-'+event.category);
          t.textContent=String(event.number);svg?.append(t);
        }
      }
      const observation=eventPanel?.querySelector('.candle-strategy-status');
      if(observation){
        observation.textContent='';
        if(eventPrefs.strategy===true){
          const observations=window.RadarStockEventTimeline.observations(series,period);
          observation.textContent=period!=='daily'?'일봉에서만 표시합니다.':series.length<22?'완전한 일봉 최소 22개가 필요합니다.':
            '종가가 직전 20거래일 고가를 새로 넘어선 관찰 '+observations.length+'건 · 매수·매도 추천 아님';
          if(clickGeom&&observations.length){
            const [left,step]=clickGeom, svg=graph.querySelector('svg');
            for(const item of observations.slice(-12)){
              const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.textContent='▲';
              t.setAttribute('x',String(left+(item.index+.5)*step));t.setAttribute('y','57');
              t.setAttribute('text-anchor','middle');t.setAttribute('class','chart-verified-event chart-verified-strategy');svg?.append(t);
            }
          }
        }
      }
      if (period==='daily' && window.RadarVideoRefs) RadarVideoRefs.stamp(graph,series,clickGeom,fallback?.videoRefs);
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
      history.hidden=slice.pages<=1;
      older.disabled=page>=slice.pages-1;
      newer.disabled=page===0;
      historyMeta.textContent=slice.pages>1?word(
        '최신부터 '+(page+1)+' / '+slice.pages+' 구간 · 전체 '+fmt.format(slice.total)+'개',
        'Window '+(page+1)+' of '+slice.pages+' from latest · '+fmt.format(slice.total)+' total'):'';
      const noPrice=fault==='missing'&&!daily.length&&!labels.slice(1).some(([k])=>minFor(k).length);
      if(issuerPanel&&noPrice&&!openedDisclosureFallback){issuerPanel.open=true;openedDisclosureFallback=true;}
      if(provider)provider.hidden=!key.startsWith('metric-')&&!noPrice;
      const dailyOnly=!labels.slice(1).some(([k])=>minFor(k).length);
      intervalGroup.hidden=noPrice||dailyOnly;
      const intervalNote=find('.candle-interval-note');
      intervalNote.hidden=noPrice||!dailyOnly||loading||!series.length||fault==='failed';
      intervalNote.textContent=intervalNote.hidden?'':word('일봉만 제공 · 분봉 원본 없음','Daily only · intraday data unavailable');
      techControls.hidden=noPrice;
      root.dataset.priceState=noPrice?'official-price-unavailable':fault==='failed'?'retryable':
        series.length?'available':loading?'loading':'period-unavailable';
      loadState.hidden=!fault||Boolean(local?.daily.length||local?.min5.length);
      const sourceLink=root.querySelector('.candle-official-source');
      if(sourceLink)sourceLink.hidden=fault!=='missing'||Boolean(local?.daily.length);

      retry.hidden=noPrice;
      retry.disabled=loading||noPrice;
      loadNote.textContent=noPrice?
        ((publicBuild||(/^index-/.test(key)&&!mayReadPrivateIndex))?
          (issuerPanel?word('공개 가격 원본은 제공하지 않습니다. 외부 시세와 공식 발표·공시를 확인하거나, 내 시세 CSV를 불러와 이 탭에서 기술지표를 계산할 수 있습니다.',
            'Public price files are not provided. View external quotes or official filings, or open your CSV to calculate indicators in this tab.'):
            word('공개 가격 원본은 제공하지 않습니다. 외부 시세를 확인하거나, 내 시세 CSV를 불러와 이 탭에서 기술지표를 계산할 수 있습니다.','Public price files are not provided. View external quotes, or open your CSV to calculate indicators in this tab.')):
          word('이 대상의 일별 원본이 아직 연결되지 않았습니다. 아래 외부 시세·공시를 보거나, 내 시세 CSV를 불러와 이 탭에서 지표를 계산할 수 있습니다.',
            'The daily source for this instrument is not connected yet. Use the external quotes and filings below, or open your CSV to calculate indicators in this tab.')):
        fault==='missing'?word('이 대상의 차트 파일이 아직 없습니다.','No full chart file is available for this instrument.'):
        (fault?word('차트 데이터를 불러오지 못했습니다.','The chart data could not be loaded.'):'');
      technical=analyzeWindow(period==='daily'?daily:full,series);
      levels=period==='daily'&&!local?.daily.length&&series.length?(fallback?.levels||[]):[];
      status();
      const reviewStatus=intradayReviewMarkets.has(key)?find('.candle-intraday-review-status'):null;
      const reviewCoverage=reviewStatus?find('.candle-intraday-review-coverage'):null;
      if(reviewStatus&&reviewCoverage){
        const v=model.intradayReview;
        reviewStatus.textContent=v?(v.candidates<intradayReviewMin
          ?word('독립 검증용 표본 부족 · 차트 마커 없음','Insufficient sample for independent validation · no chart markers')
          :word('후보 표본 확보 · 독립 검증 대기 · 차트 마커 없음','Candidate data available · independent validation pending · no chart markers'))
          :loading?word('검증용 공개 분봉 불러오는 중…','Loading public intraday data…')
          :word('검증용 공개 60분봉 미확인 · 차트 마커 없음','Verified public 60-minute input unavailable · no chart markers');
        reviewCoverage.textContent=v?word(
          '공개 차트: '+(v.first?v.first+'~'+v.last+' · ':'')+'비교 가능 '+v.complete+'일 · 관측했지만 누락·오류로 제외 '+v.incomplete+'일. '+intradayReviewStart+' 이후 비교 후보 '+v.candidates+'일 (최소 '+intradayReviewMin+'일). 검증된 독립 표본 없음.',
          'Public chart: '+(v.first?v.first+' to '+v.last+' · ':'')+v.complete+' comparable days, '+v.incomplete+' observed days excluded for missing/invalid bars. '+v.candidates+' candidate days since '+intradayReviewStart+' (minimum '+intradayReviewMin+'). No independently verified sample.'):'';
      }
      const imported=period==='daily'?Boolean(local?.daily.length):Boolean(local?.min5.length);
      const partial=period==='daily'&&!imported&&!model.daily?.length&&daily.length;
      const dataNote=series.length === 0 ? '' : [series[0][0].replace('T',' '),series.at(-1)[0].replace('T',' ')].join(' ~ ')+' · '+series.length+'개';
      meta.textContent=loading&&!series.length?'시세를 불러오는 중…':(dataNote||'조회 가능한 시세가 없습니다.');
      if (dataNote) meta.textContent+=(partial?' · 저장된 종가 일부':(period==='daily'&&series.every(r=>r[1]==null)?' · 종가선':''))+(period!=='daily'?(imported?' · 파일 시각':' · '+(model.zone||'')):'');
      buttons.forEach(b=>{
        const k=b.dataset.period;
        b.setAttribute('aria-pressed',String(k===period));
        b.disabled=k!=='daily'&&!minFor(k).length;
        b.hidden=b.disabled;
        b.title=b.disabled?'이 간격의 분봉 원본이 없습니다.':'';
      });
      graph.hidden=!series.length; nav.hidden=!series.length; empty.hidden=Boolean(series.length)||loading||noPrice;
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
    mountIssuerReferences(root,key,rows=>{
      if(!eventPanel)return;
      verifiedEvents=window.RadarStockEventTimeline.combineOfficial?.(existingEvents,rows)||existingEvents;
      renderEventList();
      if(series.length)selectedBar();
    });
    root.addEventListener('click',event=>{
      const b=event.target.closest?.('[data-issuer-date]');if(!b||!root.contains(b))return;
      const target=b.dataset.issuerDate,status=b.closest('.candle-stock-events')?.querySelector('.candle-stock-event-status')||root.querySelector('.candle-issuer-status');
      if(!status)return;
      const localDaily=imports.get(key)?.daily, hasLocalDaily=Boolean(localDaily?.length);
      // Match the visible owner-selected series; never fall back to another series for a missing date.
      const activeDaily=hasLocalDaily ? localDaily : model.daily;
      if(!activeDaily?.some(row=>row[0]===target)){
        status.textContent=hasLocalDaily ?
          word('내 CSV 일봉에서 이 거래일을 확인할 수 없습니다.','This trading day is unavailable in your local daily CSV.') :
          word('승인된 차트에서 이 거래일을 확인할 수 없습니다.','This trading day is unavailable in the published chart.');
        return;
      }
      period='daily';page=0;paint();
      const index=series.findIndex(row=>row[0]===target);
      if(index<0){status.textContent=word('현재 표시 범위 밖입니다.','Outside the visible history.');return;}
      selected=index;selectedBar();
      status.textContent=hasLocalDaily ?
        word('내 CSV에서 거래일 '+target+'의 일봉을 선택했습니다.','Selected trading date '+target+' from your local CSV.') :
        word('거래일 '+target+'의 일봉을 선택했습니다.','Selected trading date '+target+'.');
    });
    checkboxes.forEach(c=>c.addEventListener('change',()=>{
      if(c.checked)active.add(c.dataset.tech);else active.delete(c.dataset.tech);
      status();if(series.length)selectedBar();
    }));
    buttons.forEach(b=>b.addEventListener('click',()=>{period=b.dataset.period;page=0;paint();}));
    older.addEventListener('click',()=>{page++;paint();});
    newer.addEventListener('click',()=>{page=Math.max(0,page-1);paint();});
    retry.addEventListener('click',refresh);
    slider.addEventListener('input',()=>{selected=Number(slider.value);selectedBar();});
    graph.addEventListener('pointerdown',ev=>{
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
        if (result.model) {
          model=result.model;
          if(period==='daily'&&!model.daily.length&&!fallback?.daily?.length&&!imports.get(key)?.daily?.length){
            const supported=labels.slice(1).find(([k])=>model.minute[k].length);
            if(supported){period=supported[0];page=0;}
          }
        }
        fault=result.fault||null;
        loading=false;paint();
      });
    }
    refresh();
  }
  function unmount(scope) {scope?.querySelectorAll('[data-chart]').forEach(r=>mounted.get(r)?.());}
  window.RadarChart={html,mount,externalMetric,quoteLinks,unmount,rows,parse,aggregate,year,reviewIntradayCoverage,importedDaily:key=>imports.get(key)?.daily||[]};
})();
