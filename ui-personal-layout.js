/* Personal layout, version 1. Moves existing nodes only within their own view. */
(() => {
  'use strict';
  // Only these exact panels are mutable; no header, date/source block, or form container is moved.
  const specs={
    home:['.wrap',[
      ['market-board',':is(.td-decision,.l1-board)','오늘 시장판',true],['etf-overlap','#homeEtfOverlap','ETF 중복 노출'],['trade-desk','#tradeDesk','시장 데스크'],['story','#story-slot','오늘 이야기']]],
    'market/global':['#fold-global > :not(summary)',[
      ['relays','.relay-grid','글로벌 릴레이',true],['internals','.internals','시장 내부 강도'],['whales','#whale','고래 흐름'],['links','#global-link','시장 연결']]],
    'market/calendar':['#fold-calendar > :not(summary)',[['macro-compare','.macro-cmp','미국 거시지표 예상·실제']]],
    'market/sectors':['#fold-sectors > :not(summary)',[['leaders','.sector-top','주도 섹터',true],['rotation','.forecast','순환매 예상']]],
    'market/sources':['#sourceWorkbench',[],true],
    'explore/picks':['#fold-picks > :not(summary)',[['picks','.picks','관찰 종목 목록',true]]],
    'explore/flow':['#fold-flow > :not(summary)',[
      ['temperature','.thermo-grid','수급 온도'],['short','.short-layer','공매도 압력'],['flow-extra','.extra','보조 신호'],['flow-tables','.flow-tables','수급 표'],['float','.squeeze','지분율과 유통물량'],['outflow','.out-row','유출 관찰'],['cases','.cases','최근 역행 사례']]],
    'explore/etf':['#fold-etf > :not(summary)',[['etfs','.etf-grid','ETF 목록',true],['dividend','.etf-divrow','ETF 배당']]],
    'explore/etf-lab':['#etfWorkbench',[['compare','.etf-compare','ETF 비교']],true],
    'explore/themes':['.wrap',[['themes','.theme-grid','테마 목록',true]]],
    'verify/scorecard':['#fold-scorecard > :not(summary)',[['strategies','.sc-table','전략별 성적',true],['flow-evidence','.score-evidence','수급 역행 근거']]],
    'verify/content':['#fold-content > :not(summary)',[['content','.content-grid','콘텐츠 목록'],['more','.content-tail','추가 콘텐츠']]],
    'verify/guide':['#fold-guide > :not(summary)',[['guide','.g30-card','지표 가이드',true]]],
    'verify/battle':['#fold-guru > :not(summary)',[]],
    'my/watch':['.wrap',[['calendar','.td-event-board','내 일정'],['league','#leagueMy','리그 기록']]],
    // Missing-view placeholders remain fixed if the router adds them in this revision.
    'verify/combo':['.wrap',[]],
    'verify/league':['.wrap',[]]
  };
  const extras=[
    ['market-shortcuts','시장 빠른 보기',[['글로벌 릴레이','market/global'],['경제 일정','market/calendar'],['업종 자금이동','market/sectors']]],
    ['research-shortcuts','탐색 빠른 보기',[['관찰 종목','explore/picks'],['ETF 일일 원장','explore/etf-lab'],['공시·공식 뉴스','market/sources']]],
    ['verify-shortcuts','검증 빠른 보기',[['전략 성적표','verify/scorecard'],['보는 법','verify/guide'],['큰손 13F','verify/battle']]]
  ];
  const storeKey='twist:personal-layout:v1';
  let store={};
  try{const raw=JSON.parse(localStorage.getItem(storeKey)||'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))store=raw;}catch{}
  const save=()=>{try{localStorage.setItem(storeKey,JSON.stringify(store));return true;}catch{return false;}};
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;};
  for(const [view,[selector,entries,dynamic]] of Object.entries(specs)){
    const root=document.querySelector('section[data-site-view="'+view+'"]');
    const parent=root?.querySelector(selector);
    if(!parent)continue;
    let mounted;
    const mount=()=>{
      if(mounted?.isConnected||dynamic&&!parent.firstElementChild)return;
      mounted=setup(view,parent,entries);
    };
    mount();
    if(dynamic){
      // These two application renderers replace their root on data/locale updates.
      // Reattach only once after replacement. Descendant filtering refreshes do not re-mount.
      new MutationObserver(mount).observe(parent,{childList:true});
    }
  }
  function setup(view,parent,entries){
    const nodes=new Map(entries.map(([id,sel,title,locked=false])=>[id,{node:parent.querySelector(':scope > '+sel),title,locked}]).filter(([,v])=>v.node));
    const defaultsHidden=new Set();
    for(const [id,title,items] of extras){
      const available=items.filter(([,route])=>route!==view);
      const node=document.createElement('section'),heading=document.createElement('h3'),links=document.createElement('ul');
      node.className='card personal-shortcuts';node.setAttribute('data-no-entity-link','');heading.textContent=title+' · '+available.length+'곳';
      for(const [label,route] of available){
        const li=document.createElement('li'),a=document.createElement('a');a.href='#view/'+route;a.textContent=label;li.append(a);links.append(li);
      }
      node.toggleAttribute('data-personal-hidden',true);
      node.append(heading,links);parent.append(node);
      nodes.set(id,{node,title});defaultsHidden.add(id);
    }
    const defaults=[...nodes.keys()], first=nodes.get(defaults[0]);
    const anchors=defaults.map(id=>{const node=nodes.get(id).node,mark=document.createComment('layout-slot');node.after(mark);return mark;});
    const raw=store[view]||{}, unique=(xs)=>Array.isArray(xs)?[...new Set(xs.filter(x=>nodes.has(x)))]:[];
    let order=unique(raw.order); order.push(...defaults.filter(id=>!order.includes(id)));
    let hidden=new Set([...unique(raw.hidden).filter(id=>!nodes.get(id).locked),...defaults.filter(id=>defaultsHidden.has(id)&&!unique(raw.order).includes(id))]), edit=false, held=null;
    const bar=document.createElement('div');bar.className='personal-layout';bar.setAttribute('role','group');bar.setAttribute('aria-label','섹션 배치');
    const status=document.createElement('span');status.className='personal-status';status.setAttribute('role','status');
    const list=document.createElement('ol');list.className='personal-layout-list';list.hidden=true;
    const quick=document.createElement('nav');quick.className='personal-jump';quick.setAttribute('aria-label','이 페이지의 섹션으로 이동');
    const toggle=button('섹션 편집',()=>{edit=!edit;held=null;render();});toggle.className='personal-edit';
    const reset=button('기본 배치',()=>{order=[...defaults];hidden=new Set(defaultsHidden);apply('기본 배치로 되돌렸습니다.','reset');});reset.dataset.command='reset';
    bar.append(toggle,reset,status,quick,list);
    // Keep the toolbar outside editable cards and after existing heading/summary.
    parent.insertBefore(bar,first.node);
    function apply(msg,focus){
      store[view]={order:[...order],hidden:[...hidden]};
      const saved=save();render(focus);status.textContent=msg+(saved?'':' 이 브라우저에는 저장하지 못했습니다.');
    }
    function move(id,to,focus){
      const from=order.indexOf(id);
      if(from<0||to<0||to>=order.length||from===to)return;
      order.splice(from,1);order.splice(to,0,id);held=null;apply(nodes.get(id).title+' 위치를 옮겼습니다.',focus);
    }
    const jump=id=>{const node=nodes.get(id).node;node.tabIndex=-1;node.focus({preventScroll:true});node.scrollIntoView({block:'start'});};
    function render(focus){
      // Move in reverse so each marker stays a stable slot among fixed content.
      for(let i=order.length-1;i>=0;i--){
        const id=order[i],node=nodes.get(id).node;
        if(node.nextSibling!==anchors[i])parent.insertBefore(node,anchors[i]);
        node.toggleAttribute('data-personal-hidden',hidden.has(id));
      }
      toggle.textContent=edit?'섹션 편집 완료':'섹션 편집';toggle.setAttribute('aria-expanded',String(edit));
      reset.hidden=!edit;list.hidden=!edit;quick.hidden=false;
      quick.replaceChildren(...order.filter(id=>!hidden.has(id)&&!nodes.get(id).node.hidden).map(id=>button(nodes.get(id).title,()=>jump(id))));
      if(!edit){list.replaceChildren();return;}
      list.replaceChildren(...order.map((id,i)=>{
        const name=nodes.get(id).title, li=document.createElement('li'), text=document.createElement('span');
        text.textContent=name;li.dataset.personalId=id;
        const handle=document.createElement('span');handle.textContent='⠿';handle.className='personal-handle';handle.draggable=true;handle.setAttribute('aria-hidden','true');
        handle.ondragstart=e=>{held=id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',id);};
        handle.ondragend=()=>{held=null;};
        li.ondragover=e=>{if(held&&held!==id){e.preventDefault();e.dataTransfer.dropEffect='move';}};
        li.ondrop=e=>{if(held){e.preventDefault();move(held,i);}};
        const up=button('위로',()=>move(id,i-1,id+':up')),down=button('아래로',()=>move(id,i+1,id+':down'));
        up.disabled=i===0;down.disabled=i===order.length-1;up.dataset.command=id+':up';down.dataset.command=id+':down';
        up.setAttribute('aria-label',name+' 위로');down.setAttribute('aria-label',name+' 아래로');
        const visibility=button(nodes.get(id).locked?'필수':hidden.has(id)?'추가':'숨기기',()=>{if(hidden.has(id))hidden.delete(id);else hidden.add(id);apply(name+(hidden.has(id)?' 숨김':' 추가'),id+':show');});
        visibility.disabled=!!nodes.get(id).locked;visibility.dataset.command=id+':show';visibility.setAttribute('aria-label',name+' '+visibility.textContent);
        const shortcut=button('이동',()=>{jump(id);});
        shortcut.disabled=hidden.has(id);shortcut.setAttribute('aria-label',name+' 섹션으로 이동');
        li.append(handle,text,up,down,visibility,shortcut);return li;
      }));
      if(focus){const target=[...bar.querySelectorAll('[data-command]')].find(n=>n.dataset.command===focus);if(target&&!target.disabled)target.focus();else toggle.focus();}
    }
    render();return bar;
  }
})();
