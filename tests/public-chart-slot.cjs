'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const url=process.argv[2]||'http://127.0.0.1:18743/';
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
  try {
    for (const width of [1440,390,320]) {
      const p=await b.newPage({viewport:{width,height:960},isMobile:width<600,hasTouch:width<600,serviceWorkers:'block'});
      const responses=[],errors=[],raw=[];
      p.on('request',r=>{if(new URL(r.url()).pathname.includes('/data/charts/index-'))raw.push(r.url())});
      p.on('pageerror',e=>errors.push(e.message));
      // Simulate a healthy widget and an unavailable widget independently of third-party uptime.
      await p.route('https://www.tradingview-widget.com/**',async r=>{
        responses.push(new URL(r.request().url()).pathname);
        if(width===320){await r.abort();return;}
        await r.fulfill({contentType:'text/html;charset=utf-8',body:'<p>Widget fixture</p>'});
      });
      await p.goto(url);
      const slot=p.locator('#v3-root [data-v3-public-chart]');
      await slot.scrollIntoViewIfNeeded();
      assert.equal(await p.locator('body iframe').count(),2);
      assert.equal(await p.locator('#v3-root [data-v3-public-chart] iframe').count(),2);
      assert.equal(await p.locator('#public-market-widget-heading').count(),0);
      assert(await slot.evaluate(e=>e.closest('.pn')?.innerText.includes('지수 · 2주 흐름')));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const chartFrame=slot.locator('iframe').nth(1);
      assert((await chartFrame.boundingBox()).width<=width);
      assert.match(await chartFrame.getAttribute('src'),/^https:\/\/www\.tradingview-widget\.com\/embed-widget\/symbol-overview\//);
      assert.equal(await chartFrame.getAttribute('referrerpolicy'),'no-referrer');
      if(width!==320) await slot.frameLocator('iframe').first().getByText('Widget fixture').waitFor();
      const findTV=(symbol)=>p.locator('.v3-public-index-provider a[href="https://www.tradingview.com/symbols/KRX-'+symbol+'/"]');
      assert.equal(await findTV('KOSPI').count(),1);
      const idx=p.locator('[aria-label="지수"]').filter({has:p.getByRole('button',{name:'코스닥',exact:true})});
      await idx.getByRole('button',{name:'코스닥',exact:true}).click();
      await findTV('KOSDAQ').waitFor();
      const nav=p.locator('.v3-public-index-provider');
      assert.equal(await nav.getByRole('link',{name:'네이버 증권'}).getAttribute('href'),'https://stock.naver.com/domestic/index/KOSDAQ/price');
      assert.equal(await nav.getByRole('link',{name:'야후 파이낸스'}).getAttribute('href'),'https://finance.yahoo.com/quote/%5EKQ11/');
      assert.equal(await findTV('KOSDAQ').getAttribute('rel'),'noopener noreferrer');
      const fallback=nav.getByRole('link',{name:'위젯이 안 보이면 외부에서 보기'});
      await p.context().route('https://www.tradingview.com/markets/',r=>r.fulfill({contentType:'text/plain',body:'Test fallback'}));
      const [popup]=await Promise.all([p.waitForEvent('popup'),fallback.click()]);
      await popup.waitForLoadState();
      assert.equal(popup.url(),'https://www.tradingview.com/markets/');
      await popup.close();
      assert.deepEqual(raw,[]);
      assert.deepEqual(errors,[]);
      assert(responses.includes('/embed-widget/symbol-overview/'));
      if(process.env.V3_SCREENSHOTS) await p.screenshot({path:process.env.V3_SCREENSHOTS+'/public-inline-'+width+'.png'});
      console.log('PASS',width,width===320?'widget blocked, fallback works':'widget frame rendered, links and fallback work');
      await p.close();
    }
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
