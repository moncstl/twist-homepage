const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const test=require('node:test');
const script=fs.readFileSync('public-collection-status.js','utf8');
async function render(payload){
  const fields=new Map(['[data-krx]','[data-us]','[data-sync]'].map(x=>[x,{}]));
  const panel={querySelector:x=>fields.get(x)};
  const document={getElementById:()=>panel,baseURI:'https://example.com/site/'};
  const fetch=async(url,opts)=>{assert.equal(url.href,'https://example.com/site/data/collection-status.json');
    assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>payload}};
  vm.runInNewContext(script,{document,fetch,Intl,URL,Date});
  await new Promise(resolve=>setImmediate(resolve));return fields;
}
test('reports approved dates as collection dates, not analysis freshness',async()=>{
  const v=await render({version:1,checked_quarter_hour_kst:'2026-12-08T17:00:00+09:00',
    krx_latest_complete_category_date:'2026-12-07',us_latest_observed_reference_date:'2026-12-07'});
  assert.equal(v.get('[data-krx]').textContent,'2026-12-07');
  assert.match(v.get('[data-sync]').textContent,/분석 기준일과 별도/);
});
test('missing verification is not displayed as success',async()=>{
  const v=await render({version:1,checked_quarter_hour_kst:'9999-01-01T12:00:00+09:00',krx_latest_complete_category_date:'2026-12-09'});
  assert.equal(v.get('[data-krx]').textContent,'미확인');
});
