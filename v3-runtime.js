/* Minimal renderer for the locally reviewed V3 design templates. Never evaluate data or HTML. */
(() => {
  'use strict';
  const R = window.React, h = R.createElement;
  const pathRE = /\{\{\s*([\w.]+)\s*\}\}/g;
  const singleRE = /^\{\{\s*([\w.]+)\s*\}\}$/;
  const fields = {'class':'className','for':'htmlFor',tabindex:'tabIndex',maxlength:'maxLength','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin','stroke-dasharray':'strokeDasharray','fill-rule':'fillRule','clip-rule':'clipRule','stroke-opacity':'strokeOpacity','fill-opacity':'fillOpacity','vector-effect':'vectorEffect'};
  const handlers = {onclick:'onClick',onchange:'onChange',onkeydown:'onKeyDown',onfocus:'onFocus',onblur:'onBlur',onmouseenter:'onMouseEnter',onmouseleave:'onMouseLeave',onmousemove:'onMouseMove'};
  const emptyLists = new Set(['evs','p.evs','p.stories','stories','hub','rows','p.rows','risk','p.risk','flowRows','p.flowRows','secRows','p.secRows','macroRows','p.macroRows','callRows','p.callRows']);
  function get(obj,key) {
    if (key === 'true') return true;
    if (key === 'false') return false;
    return key.split('.').reduce((o,k) => (k === '__proto__' || k === 'prototype' || k === 'constructor') ? undefined : o?.[k],obj);
  }
  function expr(str) {
    const m = singleRE.exec(str);
    if (m) return scope => get(scope,m[1]);
    return str.includes('{{') ? s => str.replace(pathRE,(_,p)=>get(s,p)??'') : () => str;
  }
  function styles(str) {
    const out = {};
    for(const entry of str.split(';')) {
      const idx = entry.indexOf(':'), name = entry.slice(0,idx).trim();
      if(idx < 1 || !/^[\w-]+$/.test(name)) continue;
      const prop = name.startsWith('--') ? name : name.replace(/^-ms-/,'ms-').replace(/-([a-z])/g,(_,a)=>a.toUpperCase());
      const val = entry.slice(idx+1).trim();
      if(val && !/url\s*\(|expression\s*\(|NaN|Infinity/i.test(val)) out[prop]=val;
    }
    return out;
  }
  function safeLink(url) {
    if(typeof url !== 'string' || !url) return undefined;
    if(url === 'reports/index.html' || url === 'market-briefing.html') return url;
    if(/^#[\w/-]+$/.test(url) || /^market-detail\.html#[\w/%?=.&-]+$/.test(url)) return url;
    try {const u=new URL(url); return u.protocol === 'https:' && !u.username && !u.password ? u.href : undefined;} catch {return undefined;}
  }
  function chromeText(value) {
    if(typeof value!=="string" || !window.RadarLocale) return value;
    const core=value.trim(), localized=window.RadarLocale.text(core);
    return core && localized!==core ? value.replace(core,localized) : value;
  }
  function languageButton(key) {
    const adapter=window.RadarLocale;
    if(!adapter || typeof adapter.switchTo!=="function") return null;
    const next=adapter.language==="en"?"ko":"en";
    const label=next==="en"?"영어 메뉴로 전환 · 시장 자료는 원문 유지":"Switch navigation to Korean";
    return h("button",{key,type:"button",className:"hv v3-language-button",
      "aria-label":label,title:label,onClick:()=>adapter.switchTo(next),
      style:{flex:"0 0 44px",width:44,minWidth:44,height:44,border:"1px solid var(--ln)",borderRadius:9,fontSize:12,fontWeight:700}},
      next.toUpperCase());
  }
  function compile(node,key) {
    if(node.nodeType===3) {const template=node.textContent,f=expr(template),localize=!template.includes('{{')||template.trim()==='{{t.label}}'; return s=>{const v=String(f(s)??'');return localize?chromeText(v):v;};}
    if(node.nodeType!==1) return ()=>null;
    const tag=node.localName;
    if(tag==='sc-language') return ()=>languageButton(key);
    const kids=Array.from(node.childNodes,(a,i)=>compile(a,i));
    const children=s=>kids.map(fn=>fn(s));
    if(tag==='sc-if'){const f=expr(node.getAttribute('value'));return s=>h(R.Fragment,{key},f(s)?children(s):null);}
    if(tag==='sc-for'){
      const list=node.getAttribute('list'), f=expr(list), name=node.getAttribute('as');
      const route=list.replace(/[{}]/g,'');
      return s=>{
        const arr=f(s); if (!Array.isArray(arr) || !arr.length) return emptyLists.has(route)?h('div',{key,className:'v3-empty'},chromeText('확인된 공개 자료가 없습니다.')):null;
        return h(R.Fragment,{key},arr.map((v,i)=>h(R.Fragment,{key:(v?.code||v?.id||v?.iso||i)},children({...s,[name]:v}))));
      };
    }
    if(['script','iframe','object','embed','form','link','style'].includes(tag)) return ()=>null;
    const attrs=Array.from(node.attributes,a=>[a.name,expr(a.value),!a.value.includes('{{')||a.value.trim()==='{{t.aria}}']);
    return s=>{
      const props={key};
      for (const [k,fn,localize] of attrs) {
        const value=fn(s);
        const val=localize && ['aria-label','title','placeholder'].includes(k)?chromeText(value):value;
        if(k==='style'){if(val)props.style=styles(val);continue;}
        if(handlers[k]){if(typeof val==='function') props[handlers[k]]=val;continue;}
        if(k.startsWith('on')||k==='srcdoc')continue;
        if(k==='ref') {if(typeof val==='function')props.ref=val;continue;}
        if(k==='href'){props.href=safeLink(val);continue;}
        if(k==='src')continue;
        if(val!==undefined&&val!==null)props[fields[k]||k]=k.startsWith('aria-')&&typeof val==='boolean'?String(val):val;
      }
      if(tag==='button') props.type='button';
      if(tag==='a'&&!props.href) return h('span',props,...children(s));
      return ['input','hr','br'].includes(tag)?h(tag,props):h(tag,props,...children(s));
    };
  }
  window.V3Template=template=>{
    const t=document.createElement('template');t.innerHTML=template;
    const body=Array.from(t.content.childNodes,(n,i)=>compile(n,i));
    return vals=>h(R.Fragment,null,...body.map(f=>f(vals)));
  };
  const storageKey='twist-v3-preferences';
  function prefs(){try{return JSON.parse(localStorage.getItem(storageKey))||{};}catch{return {};}}
  function usableTheme(x){return ['light','gray','dark'].includes(x)?x:'light';}
  window.V3Logic=class extends R.Component {
    applyPreferences() {
      const saved=prefs(), theme=usableTheme(saved.theme);
      const shared={theme,stars:saved.stars||{},added:saved.added||{},vote:saved.voteKey===this.props.data.marketDate && ['long','short'].includes(saved.vote)?saved.vote:''};
      if(this.state.ph) this.setState({ph:[{...this.state.ph[0],...shared}]});
      else this.setState({...shared,density:saved.density==='compact'?'compact':'comfy'});
    }
    componentDidUpdate(_,prior) {
      const curr=this.state.ph?.[0]??this.state, old=prior.ph?.[0]??prior;
      if(['theme','stars','added','vote','density'].some(k=>curr[k]!==old[k])) {
        try{localStorage.setItem(storageKey,JSON.stringify({...prefs(),theme:curr.theme,stars:curr.stars,added:curr.added,vote:curr.vote,voteKey:this.props.data.marketDate,...(curr.density?{density:curr.density}:{})}));}catch{}
      }
    }
    render(){return this.props.template(this.renderVals());}
  };
})();
