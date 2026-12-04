const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'), base=process.argv[2]||'http://127.0.0.1:8784/index.html';
const errors=[];
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
const ready=async p=>{await p.goto(base,{waitUntil:'networkidle'});await p.locator('#v3-root [data-theme]').first().waitFor({timeout:6000});await p.evaluate(()=>document.fonts.ready);};
const ok=async(p,label)=>{assert.equal(await p.locator('#tradeDesk, #site-data, .td-panel').count(),0,label+' legacy DOM');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' horizontal overflow');assert.doesNotMatch(await p.locator('body').innerText(),/NaN|undefined|null%|오늘 장 분위기|12\/01 = 12\/02/);};
for(const w of [320,390,600,768,780,800,1024,1440]){
 const m=w<=780, p=await b.newPage({viewport:{width:w,height:844},isMobile:m,hasTouch:m,serviceWorkers:'block',reducedMotion:'reduce'});p.on('pageerror',e=>errors.push(w+' '+e.message));
 await ready(p);
 assert.equal(await p.locator('#v3-root [data-theme]').first().getAttribute('data-theme'),'light');
 await ok(p,w+' initial');
 if(process.env.V3_SCREENSHOTS&&(w===390||w===1440))await p.screenshot({path:process.env.V3_SCREENSHOTS+'/v3-'+w+'.png'});
 if(m){
  const nav=p.getByRole('navigation',{name:'하단 메뉴'}), sheet=p.getByRole('button',{name:'데이터 기준 시점과 점검 항목 보기'});
  await sheet.click();await p.getByRole('dialog',{name:'원 데이터 점검'}).waitFor(); await p.getByRole('button',{name:'닫기',exact:true}).click();
  await p.getByRole('button',{name:'그레이 테마'}).click(); assert.equal(await p.locator('[data-theme]').getAttribute('data-theme'),'gray');
  await p.getByRole('button',{name:'다크 테마'}).click();await p.getByRole('button',{name:'라이트 테마'}).click();
  for(const tab of ['시장','종목','검증','내 보드','오늘']){
   await nav.getByRole('button',{name:tab}).click(); await ok(p,w+' '+tab);
   if(tab==='검증')for(const score of ['매크로','콜·풋','종목 선점']){await p.getByRole('tab',{name:score}).click();await ok(p,w+score);}
  }
  const chart=p.getByRole('button',{name:'차트에서 날짜 고르기'});await chart.scrollIntoViewIfNeeded();
  const box=await chart.boundingBox(); await p.touchscreen.tap(box.x+box.width/3, box.y+box.height/2);
  await p.getByRole('button',{name:'이전 거래일'}).click();await ok(p,w+' chart');
 }else{
  await p.getByRole('button',{name:'그레이',exact:true}).click();assert.equal(await p.locator('[data-theme]').getAttribute('data-theme'),'gray');
  await p.getByRole('button',{name:'다크',exact:true}).click();await p.getByRole('button',{name:'라이트',exact:true}).click();
  await p.getByRole('button',{name:'검색 열기'}).click();const q=p.getByRole('textbox');await q.fill('삼성전자');await p.getByText('삼성전자',{exact:true}).last().waitFor();
  await q.press('Escape');
  for(const score of ['매크로','콜·풋','종목 선점']){await p.getByRole('tab',{name:score}).click(); await ok(p,w+score);}
 }
 await p.close();console.log('PASS',w);
}
assert.deepEqual(errors,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
