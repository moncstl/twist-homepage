(function(){
'use strict';
const nf=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
const native=(v)=>Number.isFinite(v);
const format=(v,s='')=>native(v)?nf.format(v)+s:'';
function review(holding,data,uploaded){
 const box=holding.info.detail||{}, code=holding.code, kind=holding.info.kind;
 const source=uploaded?.length?'내 CSV':'사이트 확정 종가';
 const series=uploaded?.length?uploaded:code==='005930'&&data.league?.code===code?
   (data.league.closes||[]).map(r=>[r[0],null,null,null,r[1]]):[];
 const model=window.RadarTechnical.analyze(series);
 const last=series.at(-1), m20=model.averages[20].at(-1),m60=model.averages[60].at(-1),rsi=model.rsi.at(-1);
 const tech=[m20!=null?'MA20 '+format(m20):'',m60!=null?'MA60 '+format(m60):'',rsi!=null?'RSI '+format(rsi):''].filter(Boolean).join(' · ');
 const atr=box.atr?.atr_pct,ratio=box.sh?.ratio??box.sh?.pct??box.sh?.short_ratio;
 const flow=box.fm?.state||box.fm?.label;
 const target=box.fund?.target, adr=box.fund?.date;
 const corr=[...(window.RadarRelations?.groupDetail(kind,code,data).get('시장 동행성 · 인과관계 아님')?.values()||[])].sort((a,b)=>b.rank-a.rank).slice(0,3);
 const axes=[
  ['기술 추세',tech,last?.[0],source],
  ['변동성',native(atr)?'ATR20 '+format(atr,'%'):'',box.atr?.date,'종목 기술 스냅샷'],
  ['수급',typeof flow==='string'?flow:'',box.fm?.date,'공개 수급 자료'],
  ['공매도',format(ratio,'%'),box.sh?.date||box.sh?.as_of,'공개 공매도 자료'],
  ['리서치',native(target)?'컨센서스 목표 '+format(target,'원'):'',adr,'증권사 컨센서스'],
  ['글로벌 동행성',corr.length?corr.map(x=>x.name+' '+x.detail).join(' / '):'',corr[0]?.date,'종가 상관 · 인과 아님']
 ].map(([name,value,date,source])=>({name,value,date,source}));
 return {name:holding.info.name,code,kind,weight:holding.weight,axes,corr};
}
function brief(rows,sectors,warnings){
 return ['공개 시세 기반 포트폴리오 점검. 투자 지시가 아닌 근거와 누락 데이터를 평가해 주세요.',
  '섹터: '+sectors.map(x=>String(x.sector||'미분류')+' '+(x.share/100).toFixed(2)+'%').join(', '),
  ...rows.map(x=>x.name+' ('+x.code+') '+x.weight.toFixed(2)+'%: '+x.axes.map(a=>a.name+'='+ (a.value? a.value+(a.date?' ('+a.date+')':''):'자료 없음')).join(' | ')),
  ...warnings
 ].join('\n');
}
window.RadarPortfolioReview={review,brief};
})();
