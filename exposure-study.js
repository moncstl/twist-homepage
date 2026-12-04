(function(){
'use strict';
// 분석을 시작할 때는 공식 상품 문서에서 일반 주식형임을 확인한 ETF만 허용한다.
// 추후 원천의 상품 유형 데이터로 대체한다. 이름으로 인버스/레버리지 방향을 추정하지 않는다.
const equityEtf = Object.freeze({
  '091160':'https://m.samsungfund.com/etf/product/view.do?id=2ETF07',
  '396500':'https://www.tigeretf.com/upload/etf/20250708095910009803.pdf'
});
function calculate(holdings, master){
  const assets=new Map(), sectors=new Map(), sources=new Map(), total=holdings.reduce((s,h)=>s+h.weight,0);
  let unknownAssets=0,unknownSectors=0;
  const add=(code,weight,from)=>{
    if(weight<=0)return;
    const [name,,sectorId]=master?.instruments?.[code]||[];
    const item=assets.get(code)||{code,name:name||code,weight:0,legs:new Map()};
    item.weight+=weight;item.legs.set(from,(item.legs.get(from)||0)+weight);assets.set(code,item);
    const sector=master?.sectors?.[sectorId]?.n;
    if(sector)sectors.set(sector,(sectors.get(sector)||0)+weight);else unknownSectors+=weight;
  };
  for(const h of holdings){
    if(h.info.kind==='stock'){add(h.code,h.weight,'직접');continue;}
    if(!Object.hasOwn(equityEtf,h.code)){unknownAssets+=h.weight;unknownSectors+=h.weight;continue;}
    const rows=(master?.edges||[]).filter(e=>e.type==='stock_etf'&&e.to==='etf:'+h.code&&
      e.src==='etf_holdings_daily'&&e.confidence==='observed'&&
      /^\d{4}-\d{2}-\d{2}$/.test(e.as_of||'')&&e.as_of===master.as_of&&
      /^stock:[0-9A-Z]{6}$/.test(e.from)&&Number.isFinite(e.weight)&&e.weight>0);
    const sum=rows.reduce((s,e)=>s+e.weight,0);
    if(sum<=0||sum>100+1e-8||new Set(rows.map(r=>r.from)).size!==rows.length){
      unknownAssets+=h.weight;unknownSectors+=h.weight;continue;
    }
    const residual=h.weight*Math.max(0,1-sum/100);
    unknownAssets+=residual;unknownSectors+=residual;
    sources.set(h.code,{name:h.info.name,date:master.as_of,url:equityEtf[h.code]});
    for(const r of rows)add(r.from.slice(6),h.weight*r.weight/100,h.code);
  }
  return {total,assets:[...assets.values()].sort((a,b)=>b.weight-a.weight),
    sectors:[...sectors].sort((a,b)=>b[1]-a[1]),unknownAssets,unknownSectors,sources};
}
// 새 자금만 추가하는 가정. a는 추가분이 편입 후 전체에서 차지하는 비중이다.
function simulate(holdings,master,sector,goal,code,a){
  if(!holdings.length||typeof sector!=='string'||!sector||!Number.isFinite(goal)||goal<0||goal>100||
     !Number.isFinite(a)||a<=0||a>=100)return null;
  if(!Object.values(master?.sectors||{}).some(x=>x.n===sector))return null;
  const instrument=master?.instruments?.[code];
  if(!instrument)return null;
  const kind=Object.hasOwn(equityEtf,code)?'etf':(['KOSPI','KOSDAQ'].includes(instrument[1])?'stock':null);
  if(!kind)return null;
  const before=calculate(holdings,master);
  const revised=holdings.map(h=>({...h,weight:h.weight/before.total*(100-a)}));
  revised.push({code,weight:a,info:{kind,name:instrument[0]||code}});
  const after=calculate(revised,master);
  const range=v=>{
    const found=v.sectors.find(x=>x[0]===sector)?.[1]||0;
    return {low:found,high:Math.min(v.total,found+v.unknownSectors)};
  };
  const x=range(before), y=range(after);
  const status=y.low>=goal?'확인된 비중만으로 목표 충족':(y.high<goal?'미확인분을 포함해도 목표 미달':'미확인분 때문에 목표 충족 판단 보류');
  return {before:x,after:y,goal,status,samsungBefore:before.assets.find(x=>x.code==='005930')?.weight||0,
    samsungAfter:after.assets.find(x=>x.code==='005930')?.weight||0};
}
function scenario(put,node,holdings,master){
  if(!Object.keys(master?.sectors||{}).length)return;
  const zone=put('details','',node);zone.id='pfScenario';
  put('summary','목표 섹터 · 편입 전후 비교',zone);
  put('p','희망 섹터와 목표를 직접 정하세요. 가상 편입만 계산하며 현재 보유·주문은 바꾸지 않습니다.',zone);
  const form=put('form','',zone);
  const field=(name,tag,id)=>{
    const label=put('label',name+' ',form);
    const el=put(tag,'',label);el.id=id;el.required=true;return el;
  };
  const sector=field('목표 섹터','select','pfTargetSector');
  const blank=put('option','선택',sector);blank.value='';
  [...new Set(Object.values(master.sectors).map(x=>x.n).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'))
    .forEach(name=>{put('option',name,sector).value=name;});
  const number=(label,id,min,max)=>{
    const el=field(label,'input',id);el.type='number';el.min=min;el.max=max;el.step='any';return el;
  };
  const goal=number('목표 비중 (%)','pfTargetWeight',0,100);
  const code=field('가상 편입 종목·ETF 코드','input','pfScenarioCode');
  code.maxLength=6;code.pattern='[0-9A-Za-z]{6}';code.autocomplete='off';
  const amount=number('추가분 비중 (편입 후 전체의 %, 0~100 사이)','pfScenarioWeight',0.01,99.99);
  const submit=put('button','비교',form);submit.type='submit';submit.className='btn';
  const out=put('p','',zone);out.setAttribute('role','status');
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const r=simulate(holdings,master,sector.value,goal.valueAsNumber,code.value.trim().toUpperCase(),amount.valueAsNumber);
    if(!r){out.textContent='코드나 목표를 확인하세요. 합산 지원 대상은 공개 국내 주식과 검증된 ETF 두 종목입니다.';return;}
    const p=n=>n.toFixed(2)+'%';
    const line=x=>p(x.low)+(x.high-x.low>0.005?'~'+p(x.high)+' (미확인분 범위)':'');
    out.textContent=sector.value+' · 현재 '+line(r.before)+' → 편입 가정 '+line(r.after)+' · 목표 '+p(r.goal)+' · '+r.status+
      ' · 확인된 삼성전자 노출 '+p(r.samsungBefore)+' → '+p(r.samsungAfter);
  });
}
function render(node,holdings,master){
  node.hidden=!holdings.length;node.replaceChildren();if(node.hidden)return;
  const v=calculate(holdings,master), put=(tag,value,parent=node)=>{
    const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;
  };
  const pct=n=>n.toFixed(2)+'%';
  put('h3','실질 노출 · ETF 포함');
  put('p','종목 식별 '+pct(v.total-v.unknownAssets)+' · 섹터 확인 '+pct(v.total-v.unknownSectors)+' · 섹터 미확인 '+pct(v.unknownSectors));
  const list=put('ul','');
  for(const [name,weight] of v.sectors.slice(0,4))put('li',name+' '+pct(weight),list);
  const known=put('details','');
  known.open=true;
  put('summary','종목별 합산 비중 '+v.assets.length+'개 · 큰 비중부터',known);
  for(const a of v.assets){
    const d=put('details','',known);
    put('summary',a.name+(a.legs.size>1?' 중복 노출 ':' 실질 비중 ')+pct(a.weight),d);
    const legs=put('ul','',d);
    for(const [id,weight] of a.legs){
      const src=v.sources.get(id);
      put('li',(src?.name||id)+' '+pct(weight)+(src?' · 구성 기준 '+src.date:''),legs);
    }
  }
  if(!v.assets.some(a=>a.legs.size>1))put('p','확인된 구성 안에서 중복을 찾지 못했습니다. 미확인 구간은 포함하지 않습니다.');
  for(const e of v.sources.values()){
    const p=put('p',e.name+' 구성 원본: 사이트 공개 스냅샷 '+e.date+' · ');
    const a=put('a','운용사 상품 문서',p);a.href=e.url;a.rel='noopener noreferrer';a.target='_blank';
  }
  put('p','헤지 효과: 미검증. 환율·금리·주가 중 어떤 위험을 줄일지 먼저 지정하고, 같은 기준 통화에서 스트레스 구간의 손실을 비교해야 합니다.');
  put('p',v.unknownAssets>0.005?'개선 가이드: 구성 미확인 자산부터 확인한 뒤 중복과 집중도를 다시 비교하세요.':
    '개선 가이드: 중복 비중이 큰 종목과 섹터부터, 의도한 집중인지 확인하세요.');
  scenario(put,node,holdings,master);
}
window.RadarExposureStudy={calculate,render,simulate};
})();
