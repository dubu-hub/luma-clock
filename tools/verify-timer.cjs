// Exercises the bundled page with a mock Android bridge. It cannot verify the
// phone's clock handler, whether the user starts a timer or Xiaomi's System UI.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {resolve,join} = require('node:path');
const url = pathToFileURL(resolve(process.argv[2] || '流光时钟.html')).href;

(async()=>{
  const browser = await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  try {
    const errors = [];
    const page = await browser.newPage({viewport:{width:393,height:853},isMobile:true,hasTouch:true,
      deviceScaleFactor:2,timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    const tap = selector=>page.locator(selector).tap();
    const visible = selector=>page.isVisible(selector);
    const hint = ()=>page.textContent('#timerHint');
    const disabled = ()=>page.isDisabled('#timerSend');
    const calls = ()=>page.evaluate(()=>window.calls);
    const reply = (id,text)=>page.evaluate(args=>onLumaFestivalTimer(...args),[id,text]);
    const resume = ()=>page.evaluate(()=>dispatchEvent(new Event('luma-resume')));
    const setTime = async date=>{ await page.clock.setFixedTime(new Date(date+'+08:00')); await resume() };
    const shot = async name=>{if(process.argv[3])await page.screenshot({path:join(process.argv[3],name+'.png'),scale:'css'})};
    await page.clock.setFixedTime(new Date('2026-12-18T12:34:56+08:00'));
    await page.goto(url);
    await tap('#settingsButton'); await tap('#countdownButton');
    assert.ok(!await visible('#festivalTimer'));
    await page.addInitScript(()=>{
      window.calls=[];
      window.LumaAndroid={keepScreenOn(){},setOrientation(){},isXiaomi(){return true},islandProtocol(){return 3},
        updateIsland(){},setOutsideIsland(on){calls.push(['overlay',on])},music(...v){calls.push(['music',...v])},
        requestFestivalTimer(...args){calls.push(args)}};
    });
    await page.reload(); await tap('#settingsButton'); await tap('#miEntry');
    assert.ok(await visible('#miFestivalEntry')); await shot('timer-mi');
    await tap('#miFestivalEntry');
    assert.ok(!await visible('#miPanel') && await visible('#festivalTimer'));
    assert.ok(await disabled()); assert.match(await hint(),/24 小时/);
    assert.match(await page.textContent('#timerNote'),/响铃.*超级岛/);
    assert.deepEqual(await calls(),[]);
    await tap('#timerTest');
    assert.deepEqual(await calls(),[[0,'',true,1]]);
    assert.ok(await page.isDisabled('#timerTest'));
    await page.evaluate(()=>document.querySelector('#timerTest').click());
    await reply(90,'旧回调'); assert.ok(await page.isDisabled('#timerTest'));
    await reply(1,''); assert.ok(!await visible('#timerResult'));
    assert.equal((await calls()).length,1);
    await tap('[data-event="元旦"]'); assert.ok(await disabled());
    assert.match(await hint(),/12月31日 00:00/); await shot('timer-early');
    assert.ok(await page.evaluate(()=>onLumaBack()));
    assert.ok(await visible('#miPanel') && !await visible('#countdownPanel'));
    await tap('#miBack'); assert.equal(await page.textContent('#countdownSummary'),'关闭');
    await tap('label:has(#withSeconds)'); await tap('#countdownButton');
    await tap('[data-event="元旦"]');
    await setTime('2026-12-30T23:59:59.999'); assert.ok(await disabled());
    await setTime('2026-12-31T00:00:00'); assert.ok(!await disabled()); assert.match(await hint(),/24:00:00/);
    await setTime('2026-12-31T10:08:36'); assert.match(await hint(),/13:51:24/);
    await shot('timer-ready'); assert.equal((await calls()).length,1);
    await tap('#timerSend');
    const newYear = Date.UTC(2027,0,1)/86400000;
    assert.deepEqual((await calls()).at(-1),[newYear,'元旦',false,2]);
    assert.ok(await disabled() && await page.isDisabled('#timerTest'));
    await reply(2,'系统未允许打开计时器');
    assert.match(await page.textContent('#timerResult'),/未允许/);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage['luma.v1']).countdown),'off');
    await tap('[data-event="auto"]'); assert.ok(!await visible('#timerResult'));
    await setTime('2026-12-31T23:59:59.999'); assert.match(await hint(),/00:00:01/);
    await tap('#timerSend'); assert.deepEqual((await calls()).at(-1),[newYear,'元旦',false,3]);
    await setTime('2027-01-01T00:00:00'); await reply(3,'目标已过');
    assert.ok(await disabled()); assert.match(await hint(),/今天/);
    await tap('[data-event="custom"]'); assert.ok(await disabled());
    await page.fill('#eventDate','2026-12-31'); assert.ok(await disabled()); assert.match(await hint(),/已过/);
    await page.fill('#eventDate','2027-01-02'); await page.fill('#eventName','生日');
    await setTime('2027-01-01T23:59:00'); await tap('#timerSend');
    assert.deepEqual((await calls()).at(-1),[newYear+1,'生日',false,4]);
    await reply(4,'已请求打开时钟'); await resume();
    assert.ok(await visible('#timerResult')); assert.equal((await calls()).length,4);
    await tap('#countdownDone'); assert.equal(await page.textContent('#eventDays'),'1 天');
    await page.reload(); await tap('#settingsButton');
    for (const style of ['white','black','glow']) {
      await tap(`[data-style=${style}]`); await tap('#miEntry'); await tap('#miFestivalEntry');
      assert.ok(!await disabled()); assert.match(await hint(),/00:01:00/);
      for(const [width,height] of [[280,600],[320,620],[393,853],[853,393],[1024,768]]) {
        await page.setViewportSize({width,height});
        const overflow=await page.evaluate(()=>[...document.querySelectorAll('#settingsSheet,#festivalTimer,#festivalTimer button,.timer-head')]
          .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className));
        assert.deepEqual(overflow,[],`Overflow: ${style} ${width}x${height}: ${overflow}`);
        if(style==='white' && width===320)await shot('timer-white');
        if(style==='glow' && width===853)await shot('timer-landscape');
      }
      await page.setViewportSize({width:393,height:853}); await tap('#countdownBack'); await tap('#miBack');
    }
    assert.deepEqual(await calls(),[]);
    await tap('#miEntry'); await tap('#miFestivalEntry'); await tap('#countdownDone');
    await tap('#settingsButton'); assert.ok(await visible('#settingsMain') && !await visible('#miPanel'));
    await page.evaluate(()=>{
      LumaAndroid.isXiaomi=()=>false;
      LumaAndroid.requestFestivalTimer=()=>{throw Error('Unavailable')};
    });
    await tap('#countdownButton'); await tap('#timerTest');
    assert.match(await page.textContent('#timerResult'),/无法打开/);
    assert.ok(!await page.isDisabled('#timerTest'));
    assert.deepEqual(errors,[]);
    console.log('Timer bridge: explicit requests, stale/cancel/error, holidays, draft vs saved, custom date, midnight, 24h limit, styles, rotation and web fallback passed');
  } finally {await browser.close()}
})();
