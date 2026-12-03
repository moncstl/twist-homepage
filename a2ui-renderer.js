(function () {
  'use strict';
  const catalog = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
  const version = '1.0';
  const sessions=new WeakMap();
  let counter=0;
  const bound = (value, model) => value && typeof value==='object' && typeof value['@path']==='string'
    ? value['@path'].split('/').slice(1).reduce((x,k)=> x && Object.hasOwn(x,k) ? x[k] : undefined,model) : value;
  function create(host,onAction,acceptRoute) {
    const states=new Map();let current='';
    function apply(messages,focusId) {
      for (const msg of messages) {
        if (msg.version!==version || Object.keys(msg).length!==2) throw Error('Unsupported A2UI envelope');
        if (msg.createSurface) {
          const x=msg.createSurface;
          if (x.catalogId!==catalog || states.has(x.surfaceId)) throw Error('Unsupported or duplicate A2UI surface');
          current=x.surfaceId;states.set(current,{model:{},components:new Map()});
          continue;
        }
        const x=msg.updateComponents||msg.updateDataModel||msg.deleteSurface;
        if (!x||!states.has(x.surfaceId)) throw Error('Unknown A2UI surface');
        const s=states.get(x.surfaceId);
        if(msg.deleteSurface){states.delete(x.surfaceId);current='';continue;}
        if(msg.updateDataModel){if((x.path||'/')!=='/') throw Error('Only root model updates are supported');s.model=x.value;continue;}
        for (const c of x.components){
          if(!['Text','Column','Button'].includes(c.component)) throw Error('Unsupported A2UI component');
          s.components.set(c.id,c);
        }
      }
      const s=states.get(current);
      function node(id,trail=new Set()) {
        const c=s?.components.get(id);
        if(!c||trail.has(id)||trail.size>24) return document.createTextNode('');
        const next=new Set(trail).add(id),prefix=id.split(':')[0];
        if(c.component==='Text'){
          const tags={title:'h3',caption:'p',groupTitle:'h4',kind:'small',name:'strong',detail:'span',source:'em'};
          const e=document.createElement(tags[prefix]||'span'); e.textContent=String(bound(c.text,s.model)??'');return e;
        }
        if(c.component==='Column'){
          const classes={root:'relation-hub',head:'relation-head',groups:'relation-groups',group:'relation-group',cards:'relation-cards',body:'relation-card-copy'};
          const e=document.createElement(prefix==='root'||prefix==='group'?'section':'div');
          if(classes[prefix]) e.className=classes[prefix];
          if(prefix==='root') e.setAttribute('aria-label',s.model.title||'Relationships');
          e.append(...c.children.map(k=>node(k,next)));return e;
        }
        const action=c.action?.event;
        if(!action) return document.createTextNode('');
        const context=Object.fromEntries(Object.entries(action.context||{}).map(([k,v])=>[k,bound(v,s.model)]));
        const route=action.name==='navigate'&&typeof context.route==='string'&&acceptRoute(context.route);
        if(action.name==='navigate'&&!route) return document.createTextNode('');
        const e=document.createElement(route?'a':'button');
        if(route)e.href=context.route;
        else {e.type='button';e.className='relation-more';e.setAttribute('aria-expanded',String(Boolean(context.open)));}
        e.dataset.a2uiComponent=id;
        e.append(node(c.child,next));
        e.addEventListener('click',()=>onAction({version,action:{name:action.name,surfaceId:current,sourceComponentId:id,timestamp:new Date().toISOString(),context}}));
        return e;
      }
      host.replaceChildren(...(s?[node('root')]:[]));
      if(focusId) [...host.querySelectorAll('[data-a2ui-component]')].find(e=>e.dataset.a2uiComponent===focusId)?.focus({preventScroll:true});
    }
    return {apply};
  }
  function mount(host,model,options={}) {
    const prior=sessions.get(host);
    if(prior) prior.renderer.apply([{version,deleteSurface:{surfaceId:prior.id}}]);
    delete host.dataset.a2ui;
    if(!model.groups.length){host.replaceChildren();return;}
    const id='relation-'+(++counter),open=new Set();
    function compose() {return surface(id,model,open);}
    const renderer=create(host,({action})=>{
      if(action.name!=='toggleGroup') return;
      const g=action.context.group;
      if(open.has(g))open.delete(g);else open.add(g);
      renderer.apply(compose().slice(1),action.sourceComponentId);
    },options.acceptRoute||function(x){return /^#[A-Za-z0-9][^\s]*$/.test(x);});
    const messages=compose();
    renderer.apply(messages);
    host.dataset.a2ui=version;
    sessions.set(host,{id,renderer});
  }
  function surface(surfaceId,model,open=new Set()){
    const components=[];
    function col(id,children){components.push({id,component:'Column',children});return id;}
    function text(id,path){components.push({id,component:'Text',text:{'@path':path}});return id;}
    function button(id,child,name,context){components.push({id,component:'Button',child,action:{event:{name,context}},variant:name==='navigate'?'borderless':'default'});return id;}
    const data={title:model.title,caption:model.caption,g:{}};
    const groups=model.groups.map(({label,items},i)=>{
      const k='g'+i,path='/g/'+k,show=open.has(k),list=show?items:items.slice(0,2);
      const modelGroup={title:label+' · '+items.length, more:show?model.less:model.more(items.length-2), cards:{}};
      data.g[k]=modelGroup;
      const cards=list.map((v,j)=>{
        const tag=k+'-'+j,key='c'+j,itemPath=path+'/cards/'+key;modelGroup.cards[key]=v;
        const body=col('body:'+tag,['kind','name','detail','source'].map(f=>text(f+':'+tag,itemPath+'/'+f)));
        return button('link:'+tag,body,'navigate',{route:{'@path':itemPath+'/href'}});
      });
      const children=[text('groupTitle:'+k,path+'/title'),col('cards:'+k,cards)];
      if(items.length>2)children.push(button('more:'+k,text('moreLabel:'+k,path+'/more'),'toggleGroup',{group:k,open:show}));
      return col('group:'+k,children);
    });
    col('root',[col('head',[text('title','/title'),text('caption','/caption')]),col('groups',groups)]);
    return [{version,createSurface:{surfaceId,catalogId:catalog,sendDataModel:false}},
      {version,updateComponents:{surfaceId,components}},{version,updateDataModel:{surfaceId,path:'/',value:data}}];
  }
  window.RadarA2UI={mount,surface,catalog,version};
})();
