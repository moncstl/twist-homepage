const {strict:assert}=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const context={window:{},document:{documentElement:{lang:'ko'}}};
vm.runInNewContext(fs.readFileSync(path.join(root,'chart.js'),'utf8'),context);
const {reviewIntradayCoverage,html}=context.window.RadarChart;
const plain=x=>JSON.parse(JSON.stringify(x)); // Compare across VM realms.
const chart=code=>JSON.parse(fs.readFileSync(path.join(root,'data/charts/index-'+code+'.json')));
for(const [code,complete] of [['KOSPI',236],['KOSDAQ',237]]){
  const model=reviewIntradayCoverage(chart(code));
  assert.equal(model.complete,complete);
  assert.equal(model.candidates,0);
  assert.equal(model.last,'2026-12-03');
  assert.equal(model.complete+model.incomplete,model.observed);
}
function bars(d, hours=[9,10,11,12,13]){
  return hours.map(h=>[d+'T'+String(h).padStart(2,'0')+':00',10,13,9,11,100]);
}
function cover(rows,zone='KST'){return plain(reviewIntradayCoverage({minute:{60:rows},zone}));}
const initial=bars('2026-12-03');
const candidate=bars('2026-12-04');
const incomplete=bars('2026-12-05',[9,10,11,12]);
const duplicated=bars('2026-12-06');
const brokenPrice=bars('2026-12-07');
brokenPrice[2][3]=20;
const venueOutside=bars('2026-12-08',[8,14,15,16]);
assert.deepEqual(cover(initial.concat(candidate,incomplete,duplicated,[duplicated[0]],brokenPrice,venueOutside)),
  {first:'2026-12-03',last:'2026-12-08',observed:6,complete:2,incomplete:4,candidates:1});
assert.equal(cover(candidate,'America/New_York'),null);
assert.equal(cover([['2026-02-30T09:00',10,13,9,11,0]]),null);
assert.equal(cover(candidate.map(([t,...r])=>[t+':00',...r])).candidates,1);
assert.match(html('index','KOSPI'),/장중 패턴 검증/);
assert.doesNotMatch(html('stock','005930'),/장중 패턴 검증/);
context.document.documentElement.lang='en-GB';
assert.match(html('index','KOSDAQ'),/Intraday pattern validation/);
assert.match(html('index','KOSDAQ'),/not a trading recommendation/);
console.log('KOSPI 236 and KOSDAQ 237 complete published days; zero post-cut candidates; incomplete/duplicate/bad OHLC/off-session checks passed');
