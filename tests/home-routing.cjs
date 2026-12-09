const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const redirect=fs.readFileSync('legacy-market-entry.js','utf8');
for(const [search, hash, expected] of [
  ['', '', './index.html'], ['', '#view/home', './index.html'],
  ['?archive=1', '#view/home', null], ['?archive=1','',null],
  ['', '#view/explore/flow', null], ['', '#detail/sector/330', null],
  ['', '#detail/stock/032830', null], ['', '#story/sector:330:2026-12-02', null],
]) {
  let route=null;
  const location={search,hash,replace:r=>route=r};
  vm.runInNewContext(redirect,{location,URLSearchParams,addEventListener(){}});
  assert.equal(route,expected,search+hash);
}
const template=fs.readFileSync('v3-desk.template.html','utf8');
for(const id of ['top','idx','dir','risk','flow','events','story','sector','top5','relay','verify']) {
  assert(template.includes('section id="'+id+'"'),id+' must be preserved');
}
const home=fs.readFileSync('index.html','utf8');
assert.equal(home, fs.readFileSync('desktop-dashboard.html','utf8'));
assert(!home.includes('v3-mobile-view.js'));
assert(template.includes('market-detail.html?archive=1#view/home'));
console.log('Home routing: both entry paths, archive and analytical routes preserved.');
