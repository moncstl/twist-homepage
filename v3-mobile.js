/* Mobile V3 chart gestures; the existing published-data chart owns the values. */
(() => {
  'use strict';
  const chart = document.querySelector('#v3Compare');
  const slider = chart?.querySelector('input[type="range"]');
  const plot = chart?.querySelector('svg.v3-trend-plot');
  const value = chart?.querySelector('.v3-compare-current');
  if (!slider || !plot || !value || chart.querySelector('.m3-chart-step')) return;
  const mobile = matchMedia('(max-width: 600px)');
  const controls = document.createElement('div');
  controls.className = 'm3-chart-step';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', '관측일 선택 / Select observation');
  const make = (label, glyph, step) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'm3-step-btn';
    b.setAttribute('aria-label',label); b.textContent = glyph;
    b.addEventListener('click', () => select(slider.valueAsNumber + step));
    return b;
  };
  const prev = make('이전 관측일 / Previous observation', '‹', -1);
  const next = make('다음 관측일 / Next observation', '›', 1);
  const current = document.createElement('output');
  current.setAttribute('aria-live','polite');
  current.setAttribute('aria-atomic','true');
  controls.append(prev,current,next);
  value.after(controls);
  function update() {
    const at=slider.valueAsNumber, min=Number(slider.min), max=Number(slider.max);
    prev.disabled = !Number.isFinite(at) || at <= min;
    next.disabled = !Number.isFinite(at) || at >= max;
    const selected = slider.getAttribute('aria-valuetext') || '';
    if (selected !== current.textContent) current.textContent = selected;
    chart.classList.toggle('m3-chart-mounted', Boolean(selected) && max > min);
  }
  function select(index) {
    if (!Number.isFinite(index)) return;
    const target = Math.max(Number(slider.min),Math.min(index,Number(slider.max)));
    if (slider.valueAsNumber === target) return;
    slider.valueAsNumber = target;
    slider.dispatchEvent(new Event('input',{bubbles:true}));
    update();
  }
  slider.addEventListener('input',update);
  new MutationObserver(update).observe(slider,{attributes:true,attributeFilter:['min','max','aria-valuetext']});
  plot.addEventListener('click',e=>{
    if (!mobile.matches || !chart.classList.contains('m3-chart-mounted')) return;
    const inverse = plot.getScreenCTM()?.inverse();
    if (!inverse) return;
    const point = plot.createSVGPoint();
    point.x=e.clientX; point.y=e.clientY;
    const x = point.matrixTransform(inverse).x;
    // Segment x coordinates are observed points only, including edges of visual gaps.
    const segments = Array.from(plot.querySelectorAll('line.v3-trend-line'));
    const xs = segments.length ? [segments[0].x1.baseVal.value, ...segments.map(l=>l.x2.baseVal.value)] : [];
    if (xs.length !== Number(slider.max)-Number(slider.min)+1 || xs.some(v=>!Number.isFinite(v))) return;
    const nearest = xs.reduce((best,value,i)=>Math.abs(value-x)<Math.abs(xs[best]-x)?i:best,0);
    select(nearest+Number(slider.min));
  });
  update();
})();
