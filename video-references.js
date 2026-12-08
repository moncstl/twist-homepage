(() => {
  'use strict';
  const ownPreview = document.documentElement.dataset.videoAudience === 'owner-preview'
    && ['market-radar-ux-preview.featheryhyssop64.chatgpt.site','127.0.0.1','localhost'].includes(location.hostname);
  const entries = window.RadarVideoReferenceData || {};
  function rows(kind, code) {
    if (kind !== 'stock' || !Object.prototype.hasOwnProperty.call(entries,code)) return [];
    return entries[code].flatMap((x) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || typeof x.title !== 'string') return [];
      if (x.scope==='public' && /^[A-Za-z0-9_-]{11}$/.test(x.youtube)) {
        return [{...x, label:'YouTube에서 보기', url:'https://www.youtube.com/watch?v='+x.youtube}];
      }
      if (ownPreview && x.scope==='review' && /^[A-Za-z0-9_-]{15,100}$/.test(x.drive)) {
        return [{...x, label:'Drive 검수본 보기', url:'https://drive.google.com/file/d/'+x.drive+'/view'}];
      }
      return [];
    });
  }
  function el(tag, text, cls) {
    const node=document.createElement(tag); if(text)node.textContent=text;if(cls)node.className=cls;return node;
  }
  function makeLink(r, text, cls) {
    const a=el('a',text,cls); a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label',r.date+' 관련 영상: '+r.title+' · '+r.label);return a;
  }
  function attach(scope, refs) {
    if(!scope||!refs.length||scope.querySelector('.rv-reference'))return;
    const box=el('section',null,'rv-reference');
    box.setAttribute('aria-label','관련 영상');
    box.append(el('h3','관련 영상'),el('p','해당 거래일을 이해하는 참고 자료입니다. 배당락·공시 등 시장 이벤트와 구분합니다.','rv-description'));
    const list=el('ul');
    for(const r of refs){
      const row=el('li'), time=el('time',r.date.slice(5));time.dateTime=r.date;
      row.append(time,el('span',r.scope==='review'?'검수용':'영상','rv-tag'),el('strong',r.title),makeLink(r,r.label,'rv-link'));list.append(row);
    }
    box.append(list);
    const chart=scope.querySelector('[data-chart]');
    if(chart) chart.append(box); else scope.append(box);
  }
  function stamp(host, bars, geometry, refs) {
    host.querySelector('.rv-mark-layer')?.remove();
    if(!geometry||!bars.length||!refs?.length)return;
    const [left,step,width]=geometry;
    const dates=new Map(bars.map((r,i)=>[r[0],i]));
    const layer=el('div',null,'rv-mark-layer');
    const appeared=new Set();
    for(const r of refs){
      const i=dates.get(r.date);if(i==null||appeared.has(r.date))continue;appeared.add(r.date);
      const a=makeLink(r,'영상','rv-chart-pin');
      a.style.left=((left+(i+0.5)*step)/width*100)+'%';
      a.addEventListener('pointerdown',ev=>ev.stopPropagation());
      layer.append(a);
    }
    if(appeared.size)host.append(layer);
  }
  window.RadarVideoRefs=Object.freeze({rows,attach,stamp});
})();
