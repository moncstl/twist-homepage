/* Official schedule only. The legacy calendar remains available below the new panel. */
(function () {
  'use strict';
  const panel = document.getElementById('market-calendar-official');
  if (!panel) return;
  const regions = {KR:'한국', US:'미국', JP:'일본', EU:'유로존', CN:'중국', TW:'대만', SG:'싱가포르', IN:'인도', GB:'영국', NO:'노르웨이'};
  const categories = {rates:'통화정책', prices:'물가', jobs:'고용', growth:'경기', liquidity:'유동성', rebalance:'리밸런싱', holdings:'기관 보유 공시', options:'옵션 만기', session:'휴장·조기폐장', auction:'국채 입찰·결제', earnings:'기업 실적', lockup:'락업 해제'};
  const select = panel.querySelector('#official-calendar-region');
  const category = panel.querySelector('#official-calendar-category');
  const phaseNames = {
    announced:'변경 발표', close:'장 마감 후 변경', effective:'새 구성 적용',
    published:'보유 공개', deadline:'제출 기한', last_trade:'최종거래',
    am_settlement:'개장가 기준', pm_settlement:'종가 기준', sq_settlement:'SQ 산출',
    cash_settlement:'최종 결제', holiday:'휴장', early_close:'조기폐장', auction:'국채 입찰', settlement:'국채 결제', report:'실적 발표', call:'실적 설명회', restriction_ends:'락업 종료'
  };
  const past = panel.querySelector('input');
  const rows = panel.querySelector('ul');
  const status = panel.querySelector('[role=status]');
  let snapshot;
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(new Date());
  function put(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }
  function render() {
    if (!snapshot) return;
    const events = snapshot.events.filter(e => (!select.value || e.region === select.value) &&
      (!category.value || e.category === category.value) && (past.checked || (e.scheduled_kst ? Date.parse(e.scheduled_kst) >= Date.now() : e.display_date >= today)));
    status.textContent = '공식 확인 ' + snapshot.checked_on + ' · ' + events.length + '건' +
      (events.length ? '' : ' · 표시할 일정이 없습니다.');
    rows.replaceChildren(...events.map(e => {
      const item = document.createElement('li');
      const date = e.scheduled_kst ? e.display_date + ' ' + e.scheduled_kst.slice(11,16) + ' KST'
        : e.display_date + (e.phase === 'holiday' ? ' · 현지 거래일 기준' : e.precision === 'deadline' ? (e.phase === 'deadline' ? '까지 · 현지 제출 기한' : '까지 · 현지 발표 기한') : ' · 현지 날짜, 시각 미확인');
      const source = put('a', e.source + ' 원문');
      source.href = e.source_url;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      const title = put('strong', e.label);
      if (e.scope) {
        const details = [e.scope];
        if (e.category === 'lockup') details.push('매도 가능 전환 · 실제 매도 아님');
        if (e.calendar_status === 'tentative') details.push('공식 잠정 일정');
        if (e.scheduled_kst && e.local_date !== e.display_date) details.push('현지 ' + e.local_date);
        title.append(put('small', details.join(' · ')));
      }
      if (e.holdings_as_of) {
        title.append(put('small', '보유 기준일 ' + e.holdings_as_of + ' · 실제 매매일 아님'));
      }
      item.append(put('span', regions[e.region] + ' · ' + (phaseNames[e.phase] || categories[e.category])), title, put('span', date), source);
      return item;
    }));
  }
  for (const [region, label] of Object.entries(regions)) {
    const option = put('option', label);
    option.value = region;
    select.append(option);
  }
  for (const [kind, label] of Object.entries(categories)) {
    const option = put('option', label);
    option.value = kind;
    category.append(option);
  }
  select.addEventListener('change', render);
  category.addEventListener('change', render);
  past.addEventListener('change', render);
  async function load() {
    try {
      const response = await fetch('data/market-calendar.json', {cache:'no-cache'});
      if (!response.ok) throw new Error('calendar unavailable');
      const data = await response.json();
      if (data.schema !== 'market_calendar/v1' || !Array.isArray(data.events)) throw new Error('calendar schema');
      snapshot = {...data, events:data.events.filter(e => Object.hasOwn(regions, e.region) &&
        Object.hasOwn(categories,e.category) && typeof e.display_date === 'string' &&
        typeof e.source_url === 'string' && e.source_url.startsWith('https://'))};
      render();
    } catch {
      status.textContent = '공식 일정 자료를 불러오지 못했습니다. 아래 기존 일정을 참고하세요.';
    }
  }
  load();
}());
