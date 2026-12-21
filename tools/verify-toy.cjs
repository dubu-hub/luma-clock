// Test the actual ZIP at a nested URL, including a deliberately late Toy SDK.
const {chromium} = require('playwright');
const JSZip = require('jszip');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join, extname} = require('node:path');
const base = 'https://clock.test/toy/luma/';
const sdk = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
const mime = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml', '.png':'image/png', '.mp3':'audio/mpeg'};
const mock = `
  window.reads = window.stops = 0;
  window.modesRequested = [];
  window.toy = {
    getContainerState() {
      if (++reads === 1) return Promise.resolve({safeArea:{top:95.5,bottom:86}});
      return new Promise(resolve => window.finishRead = resolve);
    },
    onContainerChange(fn) { window.pushStateToClock = fn; return () => stops++ },
    async setContainerMode(mode) { modesRequested.push(mode) }
  }`;

(async () => {
  const zip = await JSZip.loadAsync(readFileSync(join(__dirname,'..','LUMA-Bilibili-Toy.zip')),{checkCRC32:true});
  assert(zip.file('index.html') && !zip.file('sw.js') && !zip.file('manifest.webmanifest'));
  for (const path of Object.keys(zip.files)) assert(mime[extname(path)] && !path.includes('\\'),path);
  const browser = await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    let release, sdkCode = mock;
    const ready = new Promise(resolve => release = resolve);
    await page.route('**/*',async route => {
      const url = route.request().url();
      if (url === sdk) {
        await ready;
        return route.fulfill({contentType:mime['.js'],body:sdkCode});
      }
      const name = url.slice(base.length);
      const file = url.startsWith(base) && zip.file(name);
      if (!file) { errors.push(url); return route.abort() }
      return route.fulfill({contentType:mime[extname(name)],body:await file.async('nodebuffer')});
    });
    await page.goto(base+'index.html',{waitUntil:'domcontentloaded'});
    const time = page.locator('#time');
    assert.match(await time.getAttribute('aria-label'),/^\d\d:\d\d/);
    release();
    await page.waitForLoadState('load');
    const surface = page.locator('#surface');
    assert.deepEqual(await surface.boundingBox(),{x:0,y:95.5,width:390,height:662.5});
    const tap = selector => page.locator(selector).tap();
    await tap('#fullButton');
    assert.equal(await page.getAttribute('#fullButton','aria-label'),'进入全屏');
    await page.evaluate(() => pushStateToClock({immersive:true,safeArea:{top:96,bottom:80}}));
    assert.equal(await page.getAttribute('#fullButton','aria-label'),'退出全屏');
    await page.touchscreen.tap(180,410);
    await tap('#fullButton');
    await tap('[data-direction=landscape]');
    await tap('[data-direction=landscape]');
    assert.deepEqual(await page.evaluate(() => modesRequested),[
      {immersive:true},{immersive:false},{orientation:'landscape',immersive:true},{orientation:'auto'}
    ]);

    const sizes = [ // viewport width, height, then top, bottom, left, right in CSS pixels
      [390,844,96,84],[320,568,86,76],[360,640,88,64],[430,932,104,99],[768,1024,46,68],
      [844,390,86,21,59],[844,390,86,21,0,59],[844,390,0,85,0,51],[740,360,70,76,54],
      [667,375,68,80,43],[568,320,85,65,38],[568,320,0,88,0,38],[640,360,98,80],
      [360,360,66,78],[375,320,73,85],[1024,768,24,30],[844,390,0,0],[390,844,0,0]
    ];
    for (const details of [false,true]) {
      if (details) {
        await page.evaluate(() => document.querySelector('#withLunar').click());
        await tap('#settingsButton'); await tap('#countdownButton');
        await tap('[data-event=auto]'); await tap('#countdownDone');
      }
      for (const [width,height,top,bottom,left=0,right=0] of sizes) {
        await page.setViewportSize({width,height});
        const bad = await page.evaluate(safeArea => {
          pushStateToClock({safeArea,immersive:true});
          const rect = s => document.querySelector(s).getBoundingClientRect();
          const s = rect('#surface'), stage = rect('#stage'), bad = [];
          if (s.top!==safeArea.top || s.left!==safeArea.left || s.right!==stage.width-safeArea.right || s.bottom!==stage.height-safeArea.bottom) bad.push('insets');
          const boxes = ['nav','.brand','#modes','#calendar','#time','#countdown','.watermark'].map(x=>[x,rect(x)]).filter(([,r])=>r.width);
          for (const [i,[name,r]] of boxes.entries()) {
            if (r.left<s.left-.5 || r.top<s.top-.5 || r.right>s.right+.5 || r.bottom>s.bottom+.5) bad.push(name);
            for (const [other,b] of boxes.slice(i+1)) {
              if (r.left<b.right && b.left<r.right && r.top<b.bottom && b.top<r.bottom) bad.push(name+' overlaps '+other);
            }
          }
          if (rect('#time').height < 28) bad.push('digits too small');
          for (const id of ['settings','music']) {
            document.getElementById(id+'Button').click();
            const dialog = document.getElementById(id+'Sheet'), box = dialog.getBoundingClientRect();
            if (box.top<s.top-.5 || box.bottom>s.bottom+.5 || box.left<s.left-.5 || box.right>s.right+.5) bad.push(id);
            dialog.close();
          }
          return bad;
        },{top,bottom,left,right});
        assert.deepEqual(bad,[],`${width}x${height} ${top}/${bottom}, details=${details}: ${bad}`);
        if (process.argv[2] && details && top) await page.screenshot({path:join(process.argv[2],`toy-${width}-${top}-${left}.png`),scale:'css'});
      }
    }
    await page.evaluate(() => {
      dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      pushStateToClock({safeArea:{top:140}});
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    assert.equal((await surface.boundingBox()).y,0);
    assert.deepEqual(await page.evaluate(()=>[reads,stops]),[2,1]);
    await page.evaluate(() => {
      pushStateToClock({safeArea:{top:71,bottom:43}});
      finishRead({safeArea:{top:25}});
    });
    assert.equal((await surface.boundingBox()).y,71);
    for (sdkCode of ['',`window.toy={async getContainerState(){throw Error('unsupported')},onContainerChange(){throw Error('unsupported')}}`]) {
      await page.reload();
      assert.equal((await surface.boundingBox()).y,0);
      assert.match(await time.getAttribute('aria-label'),/^\d\d:\d\d/);
    }
    assert.deepEqual(errors,[]);
    console.log(`ZIP, ${sizes.length*2} Toy layouts, dialogs, host controls, cleanup, race and Web fallback passed`);
  } finally { await browser.close() }
})();
