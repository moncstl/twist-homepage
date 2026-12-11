(function(){
'use strict';
const en=()=>window.RadarLocale?.language==='en';
const tr=(a,b)=>en()?b:a;
const make=(t,s)=>Object.assign(document.createElement(t),s==null?{}:{textContent:s});
const domains=new Set(['dart.fss.or.kr','englishdart.fss.or.kr','opendart.fss.or.kr','www.sec.gov','data.sec.gov','www.federalreserve.gov']);
const sections=[['summary','공시 요약','Summary'],['segments','부문 매출','Segment revenue'],['outlook','전망','Outlook'],['cashflow','현금흐름','Cash flow'],['commitments','약정','Commitments']];
const state=new WeakMap();
const copies=new Map();
let snapshot;
function url(source){
 try{const x=new URL(source);return x.protocol==='https:'&&domains.has(x.hostname)&&!x.username&&!x.password?x.href:null;}catch(e){return null;}
}
function action(label,href,ext=false){
 const a=make('a',label); a.href=href;a.className='obj-action context-action';
 if(ext){a.target='_blank';a.rel='noopener noreferrer';}
 return a;
}
function record(raw){
 if(!raw||typeof raw.id!=='string'||!/^[A-Za-z0-9._:-]{2,120}$/.test(raw.id)||!url(raw.url)||
    typeof raw.title!=='string'||!raw.title.trim()||!/^\d{4}-\d{2}-\d{2}(T[^\s]+)?$/.test(raw.publishedAt||'')||!Number.isFinite(Date.parse(raw.publishedAt))||
    typeof raw.lang!=='string'||!(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(raw.lang))) return null;
 const clip=x=>typeof x==='string'?x.trim().slice(0,6000):'';
 const fields={};
 for(const [k] of sections)fields[k]=clip(raw.sections?.[k]);
 return {id:raw.id,title:clip(raw.title).slice(0,260),publishedAt:raw.publishedAt,lang:raw.lang,url:url(raw.url),
   ticker:typeof raw.ticker==='string'&&/^[A-Z0-9._-]{1,12}$/.test(raw.ticker)?raw.ticker:'',sections:fields};
}
function date(s){
 const d=new Date(s);
 if(!Number.isFinite(+d))return '';
 if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
 return new Intl.DateTimeFormat(en()?'en':'ko',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(d)+' KST';
}
function mount(root,ticker){
 if(state.get(root)===String(ticker||''))return;
 state.set(root,String(ticker||''));
 root.replaceChildren();
 const refs=make('section');refs.className='card source-desk';
 refs.append(make('h2',ticker?tr('공시 원문: ','Filings: ')+ticker:tr('원문 출처 · 공식 발표','Primary sources and releases')),
   make('p',tr('자료가 있는 경우에만 연결합니다. 공식 원문과 개인 해석은 구분됩니다.','Links use verified records only. Original material is kept separate from interpretation.')));
 if(ticker)refs.append(action(tr('같은 종목 상세','Back to instrument'),'#detail/stock/'+encodeURIComponent(ticker)));
 refs.append(action('OpenDART','https://opendart.fss.or.kr/intro/main.do',true),
   action('SEC EDGAR','https://www.sec.gov/search-filings',true),action(tr('연준 보도자료','Federal Reserve releases'),'https://www.federalreserve.gov/feeds/feeds.htm',true));
 root.append(refs);
 const local=make('section');local.className='card source-desk';
 local.append(make('h3',tr('공시 5단 보기 · 내 JSON 파일','Five-section filing view · Import JSON')),
   make('p',tr('공식 원문 링크가 있는 구조화 자료를 이 탭에서만 표시합니다. 자동 요약으로 대체하지 않습니다.','Open structured notes linked to a primary filing. Nothing is uploaded or generated.')));
 const example=make('details'), eg=make('summary',tr('JSON 형식 예시','JSON field example')), pre=make('pre');
 pre.textContent=JSON.stringify({id:'filing-id',ticker:ticker||'005930',title:'Report title',lang:'ko',publishedAt:'YYYY-MM-DD',url:'https://…',sections:{summary:'',segments:'',outlook:'',cashflow:'',commitments:''}},null,2);
 example.append(eg,pre);
 const label=make('label',tr('공시 JSON 선택','Choose filing JSON')), input=make('input');input.type='file';input.accept='.json,application/json';label.append(input);
 const status=make('p');status.setAttribute('role','status');
 const out=make('div');
 function render(){
  out.replaceChildren();
  for(const x of [...copies.values()].filter(x=>!ticker||x.ticker===ticker)){
   const article=make('article');article.lang=x.lang;
   article.append(make('h4',x.title),make('p',[x.ticker,date(x.publishedAt),x.lang].filter(Boolean).join(' · ')),action(tr('공시 원문','Primary filing'),x.url,true));
   const dl=make('dl');
   for(const [k,ko,eng] of sections)dl.append(make('dt',tr(ko,eng)),make('dd',x.sections[k]||tr('자료 없음','Not supplied')));
   article.append(dl);out.append(article);
  }
 }
 input.addEventListener('change',async()=>{
  const file=input.files[0];
  if(!file)return;
  try{
   if(file.size>1024*1024)throw Error('large');
   const parsed=JSON.parse(await file.text()), a=Array.isArray(parsed)?parsed:[parsed];
   if(!a.length||a.length>25)throw Error('count');
   const set=a.map(record);if(set.some(r=>!r))throw Error('invalid');
   set.forEach(r=>copies.set(r.id,r));render();
   status.textContent=ticker&&!set.some(r=>r.ticker===ticker)?
       tr('지금 선택한 종목 코드와 일치하는 공시가 없습니다.','No filing matches the current instrument.'):
       tr('이 브라우저 탭에서만 열었습니다.','Opened in this browser tab only.');
  }catch(e){status.textContent=tr('형식 또는 원문 출처를 확인해 주세요. (공식 출처, 최대 25건·1MB)','Check the format and primary-source URL (25 records / 1 MB max).');}
  finally{input.value='';}
 });
 local.append(example,label,status,out);render();root.append(local);
 if(ticker)return;
 const feed=make('section');feed.className='card source-desk';
 feed.append(make('h3',tr('연준 통화정책 보도자료','Fed monetary-policy releases')));
 const fbody=make('div',tr('원본 목록 불러오는 중…','Loading the snapshot…'));feed.append(fbody);root.append(feed);
 if(!snapshot)snapshot=fetch('data/fed_releases.json').then(r=>{if(!r.ok)throw Error('missing');return r.json();}).catch(()=>null);
 snapshot.then(x=>{
  if(!fbody.isConnected)return;
  fbody.replaceChildren(make('p',x?tr('정적 스냅샷 · 기준 ','Static snapshot through ')+x.through:tr('스냅샷 없음 · 위에서 공식 원문을 열 수 있습니다.','Snapshot unavailable; use the official source above.')));
  const ul=make('ul');
  for(const row of x?.items||[]){
   const u=url(row.url);if(!u)continue;
   const li=make('li'),a=action(tr(row.titleKo||row.title,row.title),u,true);a.lang=!en()&&row.titleKo?'ko':'en';
   li.append(a,make('small',date(row.publishedAt)+' · Federal Reserve'));ul.append(li);
  }
  fbody.append(ul);
 });
}
window.RadarSources={mount,record};
})();
