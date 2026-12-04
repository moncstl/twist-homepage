export const levels = { easy: "쉬운 설명", standard: "핵심 요약", pro: "전문가 보기" };
export const goals = { market: "시장 읽기", learn: "배우기", income: "현금흐름 점검" };
export const rhythms = {
  day: ["매일",0], quarter: ["분기",3], half: ["반기",6], year: ["1년",12], two: ["2년",24]
};
export const defaults = {rhythm:"day",level:"standard",goal:"market",last:""};
export const presets = {
  learn:{rhythm:"quarter",level:"easy",goal:"learn"},
  daily:{rhythm:"day",level:"pro",goal:"market"},
  rebalance:{rhythm:"half",level:"standard",goal:"market"},
  income:{rhythm:"year",level:"easy",goal:"income"}
};
export const destination = {
  calendar:["다가오는 일정","#calendar"], market:["시장 브리핑","#top"],
  world:["세계 시황","#global"], portfolio:["내 보유","#portfolio"],
  etf:["ETF 구성","#etf"], evidence:["가설 검증","#scorecard"]
};
const checked = (map,value,fallback) => Object.hasOwn(map,value) ? value : fallback;
export function normalize(input={}) {
  const x = input && typeof input==="object" ? input : {};
  return {
    rhythm:checked(rhythms,x.rhythm,defaults.rhythm),
    level:checked(levels,x.level,defaults.level),
    goal:checked(goals,x.goal,defaults.goal),
    last:parseDay(x.last)?x.last:""
  };
}
function parseDay(value) {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value ? date:null;
}
export function nextReview(last,rhythm) {
  const d=parseDay(last), months=Object.hasOwn(rhythms,rhythm)?rhythms[rhythm][1]:0;
  if (!d || !months) return "";
  const day=d.getUTCDate(), startMonth=d.getUTCMonth();
  const lastDay=new Date(d);
  lastDay.setUTCMonth(startMonth+months+1,0);
  d.setUTCMonth(startMonth+months,Math.min(day,lastDay.getUTCDate()));
  return d.toISOString().slice(0,10);
}
const summaries={reaction:"장중 지수와 섹터 등락, 발표 전후를 함께 봅니다.",agenda:"중요 일정의 예상치와 발표 시각을 확인합니다.",fund:"외국인·기관 수급과 주요 섹터의 흐름을 대조합니다.",weights:"목표 비중과 현재 비중의 차이를 비교합니다.",exposure:"직접 보유와 ETF 편입분을 합쳐 종목별 노출을 봅니다.",cash:"현금 여유와 앞으로 쓸 돈, 분배금 일정을 확인합니다.",risk:"상위 종목과 섹터가 차지하는 비중을 점검합니다.",history:"이전 점검일의 기록과 이번 기준일을 비교합니다."};
const cards={
  reaction:["시장 움직임","방금 어떤 일이 있었고 가격은 어떻게 움직였는지 봅니다.","발표·가격 기준 시각과 시장·섹터 동조 여부를 대조합니다.","market"],
  agenda:["다음 발표","시장에 영향을 줄 수 있는 날짜를 먼저 봅니다.","예정 시각, 확정치 유무, 반영 거래일을 나눠 확인합니다.","calendar"],
  fund:["섹터와 돈의 흐름","어떤 업종에 돈이 들어오고 나가는지 비교합니다.","시장별 수급·거래대금과 시차, 같은 기준일의 업종 상대수익을 비교합니다.","world"],
  weights:["목표 비중과 지금 비중","처음 정한 투자 비율에서 얼마나 달라졌는지 봅니다.","목표 대비 비중 차이(%p)를 확인하고 가격·환율·입출금을 분리해 봅니다.","portfolio"],
  exposure:["ETF 안의 중복","여러 ETF 안에 같은 회사가 얼마나 들어 있는지 봅니다.","직접 비중과 ETF별 편입분을 합치고 기준일·미확인 구성 비중을 따로 표시합니다.","etf"],
  cash:["생활비와 현금흐름","쓸 돈과 투자할 돈을 구분해 부족한 구간이 있는지 확인합니다.","예정 지출, 유동성, 분배금 변동·환율 민감도를 구분해 봅니다.","portfolio"],
  risk:["집중과 하락 부담","한 회사나 업종에 너무 몰려 있지 않은지 확인합니다.","집중도, 하락 구간과 미확인 노출을 분리합니다. 헤지 효과는 검증 전 단정하지 않습니다.","portfolio"],
  basics:["예시로 익히기","예시: 한 회사가 들어 있는 두 바구니를 사면 그 회사 비중이 겹칩니다.","직접 보유와 간접 노출을 가상 비중으로 분해합니다. 실제 매매는 하지 않습니다.","etf"],
  sources:["근거와 조건","어떤 자료로 판단했고, 무엇은 아직 모르는지 확인합니다.","최초 공개·개정 시각, 표본 수, 비교군과 누락 조건을 분리합니다.","evidence"],
  history:["계획과 결과 비교","처음 계획과 지금 상태를 비교해 기록합니다.","선택한 기간의 변화와 그 기간의 관찰 가설을 확인합니다. 없는 기간은 채우지 않습니다.","evidence"]
};
export function buildView(input) {
  const p=normalize(input), day=p.rhythm==="day", months=rhythms[p.rhythm][1];
  let ids = p.goal==="learn" ? ["basics","agenda","exposure"] :
    p.goal==="income" ? (day?["cash","agenda","risk"]:["cash","risk","weights"]) :
    day ? ["reaction","agenda","fund"]:["weights","exposure","history"];
  if(p.level==="pro") ids=[...ids,"sources"];
  const heading = p.goal==="learn" ? "예시로 시장 읽기" :
    p.goal==="income" ? "현금흐름과 위험 점검" :
    day ? "오늘의 시장 브리핑" : rhythms[p.rhythm][0]+" 리밸런싱 점검";
  const sub = p.goal==="learn" ? "가격과 용어를 예시로 익힙니다. 계좌나 주문 연결 없이 볼 수 있어요." :
    p.goal==="income" ? "장중 등락보다 생활비, 현금 여유, 자산 집중을 먼저 봅니다." :
    day ? "시장이 언제, 무엇에 반응했는지 순서대로 봅니다." :
    `최근 점검부터 ${months}개월을 기준으로 목표 비중과 실제 노출을 비교합니다.`;
  const next=nextReview(p.last,p.rhythm);
  return {p,heading,sub,day,next,items:ids.map(id=>{
    const [title,easy,pro,to]=cards[id];
    const detail=p.level==="easy"?easy:p.level==="pro"?pro: p.goal==="learn" ? easy : (summaries[id]||easy);
    return {id,title,detail,to,link:destination[to]};
  })};
}
