const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const redirect=fs.readFileSync('market-entry.js','utf8');
for(const [search,hash,expected] of [
 ['', '', './market-detail.html#view/home'], ['', '#home','./market-detail.html#view/home'],
 ['', '#view/explore/flow','./market-detail.html#view/explore/flow'],
 ['', '#detail/sector/330','./market-detail.html#detail/sector/330'],
 ['', '#detail/stock/032830','./market-detail.html#detail/stock/032830'],
 ['', '#story/sector:330:2026-12-02','./market-detail.html#story/sector:330:2026-12-02'],
 ['', '#home-charts-title','./market-summary.html#home-charts-title'],
 ['?view=mobile','#calendar','./market-summary.html#calendar'], ['', '#search','./market-summary.html#search']
]) {
 let actual;
 vm.runInNewContext(redirect,{location:{search,hash,replace:r=>actual=r},URLSearchParams});
 assert.equal(actual,expected,search+hash);
}
const template=fs.readFileSync('v3-desk.template.html','utf8');
for(const id of ['top','idx','dir','risk','flow','events','story','sector','top5','relay','verify']) {
 assert(template.includes('section id="'+id+'"'),id+' must be preserved');
}
const summary=fs.readFileSync('market-summary.html','utf8');
assert.equal(summary,fs.readFileSync('desktop-dashboard.html','utf8'));
assert(!summary.includes('v3-mobile-view.js'));
assert(fs.readFileSync('market-detail.html','utf8').includes('class="market-landing-nav"'));
console.log('Market home and summary separated; existing analytical routes preserved.');
