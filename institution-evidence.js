(function(){
'use strict';
// 회사 단위 공시. 보통주 클래스의 주식 수, 매수일, 매수액으로 해석하지 않는다.
// 목록 밖 종목·기관은 미수집 상태지 미보유가 아니다. 이 파일은 자동 갱신 원천이 아닌 검증 샘플이다.
const source='https://www.nbim.no/no/beholdningene';
const sample=Object.freeze({
  '005930':{institution:'노르웨이 국부펀드',label:'공시상 보유',pct:1.88,period:'2026-06-30',source},
  '000660':{institution:'노르웨이 국부펀드',label:'공시상 보유',pct:1.44,period:'2026-06-30',source}
});
function evidence(code){return Object.hasOwn(sample,code)?{...sample[code]}:null;}
function html(code){
  const row=evidence(code);
  if(!row)return '';
  // 출력 값은 위의 고정된 검토 데이터에서만 온다. 입력 코드나 외부 문서 텍스트를 HTML에 넣지 않는다.
  return '<section class="card d-card wide" aria-label="기관 보유 공시"><h3>기관 보유 공시 <em>검증 샘플</em></h3>'+
    '<p><strong>'+row.institution+' · '+row.label+'</strong> · 지분율 '+row.pct+'% · '+row.period+' 기준</p>'+
    '<p class="d-hint">회사 단위 공시입니다. 보통주 종류별 비중이나 거래일은 확인되지 않으며, 신규 매수를 뜻하지 않습니다. '+
    '<a href="'+row.source+'" target="_blank" rel="noopener noreferrer">공식 보유 내역</a></p></section>';
}
window.RadarInstitutionEvidence={evidence,html};
})();
