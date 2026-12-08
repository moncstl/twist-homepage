const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const prefix=process.argv[2]||'';
function make(tag){
 return {tag,children:[],attrs:{},style:{},className:'',append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parent=this;},
 querySelector(sel){for(const child of this.children){if('.'+child.className===sel||child.tag===sel)return child;const nested=child.querySelector(sel);if(nested)return nested;}return null;},
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(){}};
}
function load(host,aud){
 const context={URL,document:{documentElement:{dataset:{videoAudience:aud}},createElement:make},location:{hostname:host},window:{}};
 for(const n of ['video-reference-data.js','video-references.js']) vm.runInNewContext(fs.readFileSync(prefix+n,'utf8'),context);
 return context.window.RadarVideoRefs;
}
for(const flavor of ['public','preview']){
 const api=load(flavor==='public'?'moncstl.github.io':'market-radar-ux-preview.featheryhyssop64.chatgpt.site','owner-preview');
 const one=api.rows('stock','047050'); const tesla=api.rows('stock','TSLA');
 assert.equal(one.length,1);assert.equal(one[0].url,'https://www.youtube.com/watch?v=qOkXOs2tAC0');
 assert.equal(tesla.length,flavor==='preview' && prefix ? 1 : 0);
 assert.equal(api.rows('stock','005930').length,0);
 const scope=make('div');api.attach(scope,one);api.attach(scope,one);assert.equal(scope.children.length,1);
 const plot=make('div');
 api.stamp(plot,[['2026-11-30'],['2026-12-02']],[8,100,350],one);
 assert.equal(plot.children.length,0);
 api.stamp(plot,[['2026-11-30'],['2026-12-01'],['2026-12-02']],[8,100,350],one);
 assert.equal(plot.children.length,1);const marker=plot.children[0].children[0];
 assert.equal(marker.href,one[0].url);assert.equal(marker.style.left,158/350*100+'%');
 api.stamp(plot,[['2026-12-02']],[8,100,350],one);assert.equal(plot.children.length,0);
}
console.log('video refs: scoped URLs, exact dated pin, stale pin removal, and duplicate prevention passed');
