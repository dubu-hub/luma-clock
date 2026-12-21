// A page can opt in, but must never draw a second capsule inside the clock.
// Run against the standalone page or assets/clock.html extracted from the APK.
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const {resolve,join} = require('node:path');
const assert = require('node:assert/strict');
const url = pathToFileURL(resolve(process.argv[2] || '流光时钟.html')).href;
(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  try {
    const errors=[];
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2.75,timezoneId:'Asia/Shanghai'});
    page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.clock.setFixedTime(new Date('2026-12-18T10:08:36+08:00'));
    await page.addInitScript(()=>{
      if (!localStorage.getItem('luma.v1')) localStorage.setItem('luma.v1',JSON.stringify({withIsland:true,monoIsland:true}));
      window.requests=[];
      window.LumaAndroid={keepScreenOn(){},setOrientation(){},isXiaomi(){return false},
        setOutsideIsland(on){requests.push(['toggle',on])},updateIsland(hour24,seconds,events,automatic){requests.push(['config',hour24,seconds,JSON.parse(events),automatic])},
        followMusic(...args){requests.push(['phone',...args])},music(...args){requests.push(args)}};
    });
    const tap=s=>page.locator(s).tap(), visible=s=>page.isVisible(s), last=()=>page.evaluate(()=>requests.at(-1));
    const state=(on,reason='')=>page.evaluate(a=>onLumaOutside(...a),[on,reason]);
    const assertAbsent=async()=>assert.equal(await page.locator('#island,#islandToggle,#islandPanel,.island-open').count(),0);
    await page.goto(url);await assertAbsent();assert.equal(await last(),undefined);
    await tap('#settingsButton');assert.ok(await visible('#outsideIsland'));assert.ok(!await visible('#miEntry'));
    await tap('#outsideIsland');assert.deepEqual(await last(),['toggle',true]);
    await state(false,'denied');assert.equal(await page.getAttribute('#outsideIsland','aria-checked'),'false');
    await tap('#outsideIsland');await state(true);assert.deepEqual(await last(),['config',true,true,[],false]);
    if(process.argv[3])await page.screenshot({path:join(process.argv[3],'outside-settings.png'),scale:'css'});
    await tap('#countdownButton');await tap('[data-event="元旦"]');await tap('#countdownDone');
    assert.deepEqual((await last())[3][0],[Date.UTC(2027,0,1)/86400000,'元旦']);
    await tap('#settingsButton');await tap('label:has(#hour24)');await tap('label:has(#withSeconds)');
    assert.deepEqual((await last()).slice(0,3),['config',false,false]);
    await tap('#countdownButton');await tap('[data-event="auto"]');await tap('#countdownDone');
    const schedule=(await last())[3];assert.equal(schedule[0][1],'冬至');assert.equal(schedule[1][1],'圣诞节');
    assert.ok(schedule.slice(1).every(([d],i)=>d > schedule[i][0]));
    for(const style of ['black','white','glow']) {
      await page.evaluate(s=>document.querySelector(`[data-style=${s}]`).click(),style);
      for(const [width,height,safe] of [[390,844,[33,0,21,0]],[844,390,[0,0,24,45]],[390,844,[0,0,0,0]]]) {
        await page.setViewportSize({width,height});
        await page.evaluate(s=>onLumaInsets(...s.map(n=>n*devicePixelRatio),0,[[490,8,580,90]],false),safe);
        await assertAbsent();
        const before=await page.locator('#time').boundingBox();await state(false);await state(true);
        assert.deepEqual(await page.locator('#time').boundingBox(),before);
      }
    }
    await tap('#musicButton');await tap('label:has(#systemMusic)');await tap('#demo');
    assert.deepEqual(await last(),['demo',0,'蓝调时刻',1]);
    const signal=(...args)=>page.evaluate(a=>onLumaTrack(...a),args);
    await signal(1,'playing','demo','蓝调时刻',6400,43636,false);
    await tap('#playPause');assert.equal((await last())[0],'pause');await signal(1,'paused','demo','蓝调时刻',6500,43636,false);
    await tap('#playPause');assert.equal((await last())[0],'play');await signal(1,'playing','demo','蓝调时刻',6600,43636,false);
    await page.evaluate(()=>dispatchEvent(new Event('luma-background')));assert.equal((await last())[0],'play');await assertAbsent();
    await page.evaluate(()=>dispatchEvent(new Event('luma-resume')));await assertAbsent();
    await page.setInputFiles('#file',resolve('assets/blue-hour.mp3'));assert.equal((await last())[0],'file');
    await signal(2,'playing','file','blue-hour.mp3',7200,43636,false);assert.ok(await visible('#trackPermission'));
    await signal(1,'idle','','',0,0,false);assert.ok(await visible('.playback'));
    await tap('#trackPermission');assert.equal((await last())[0],'meter');
    await signal(2,'playing','file','blue-hour.mp3',7600,43636,true);assert.equal(await visible('#trackPermission'),false);
    await page.evaluate(()=>{onLumaTrackBands(2,'playing',880,210,140);position.value=12;position.dispatchEvent(new Event('input'))});
    assert.deepEqual((await last()).slice(0,2),['seek',12000]);
    await tap('#phoneAudio');assert.deepEqual(await page.evaluate(()=>requests.slice(-2).map(x=>x[0])),['stop','phone']);
    await page.evaluate(()=>onLumaPlayback(3,'playing',520,400,200));
    await signal(2,'playing','file','old.mp3',7600,43636,true);assert.ok(await visible('#phoneMeter'));
    await tap('#musicSheet .close');await tap('#fullButton');await assertAbsent();await page.evaluate(()=>onLumaBack());
    await tap('#settingsButton');await tap('#outsideIsland');assert.deepEqual(await last(),['toggle',false]);await state(false);
    await tap('#settingsSheet .close');await page.reload();await assertAbsent();
    assert.ok(await page.evaluate(()=>!requests.some(r=>r[0]==='toggle')));
    const web=await browser.newPage();await web.goto(url);await web.locator('#settingsButton').click();assert.equal(await web.isVisible('#outsideIsland'),false);assert.equal(await web.isVisible('#miEntry'),false);
    await xiaomiTest(browser,errors);
    assert.deepEqual(errors,[]);
    console.log('No in-app island or reserved space, consent, denial, migration, calendar rollover schedule, media transport, stale callbacks and web fallback passed');
  }finally{await browser.close()}
})();

async function xiaomiTest(browser,errors) {
  // Simulate the device bridge at the supplied phone's aspect ratio, not the
  // vendor System UI. Neither playback nor a protocol value proves promotion.
  const page=await browser.newPage({viewport:{width:393,height:853},isMobile:true,hasTouch:true,deviceScaleFactor:2.94,timezoneId:'Asia/Shanghai'});
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.setFixedTime(new Date('2026-12-18T10:08:36+08:00'));
  await page.addInitScript(()=>{
    window.protocol=3;
    window.calls=[];
    window.LumaAndroid={keepScreenOn(){},setOrientation(){},isXiaomi(){return true},islandProtocol(){return protocol},
      setOutsideIsland(on){calls.push(['toggle',on])},updateIsland(h,s,dates,auto){calls.push(['config',h,s,JSON.parse(dates),auto])},
      followMusic(...v){calls.push(['meter',...v])},music(...v){calls.push(v)}};
  });
  const tap=s=>page.locator(s).tap(),mode=m=>tap(`[data-island=${m}]`);
  const selected=()=>page.getAttribute('[data-island][aria-pressed=true]','data-island');
  const last=()=>page.evaluate(()=>calls.at(-1)),state=(on,reason='')=>page.evaluate(a=>onLumaOutside(...a),[on,reason]);
  const shot=async name=>{if(process.argv[3])await page.screenshot({path:join(process.argv[3],name+'.png'),scale:'css'})};
  const start=async()=>{await tap('#settingsButton');assert.ok(!await page.isVisible('#outsideIsland'));await tap('#miEntry')};
  await page.goto(url);await state(false);await start();assert.equal(await selected(),'off');
  assert.match(await page.textContent('#miProtocol'),/v3/);
  await mode('native');assert.equal(await selected(),'native');assert.equal(await last(),undefined);
  assert.ok(await page.isChecked('#systemMusic'));await shot('mi-native');
  await tap('#miTest');assert.deepEqual(await last(),['demo',0,'蓝调时刻',1]);
  assert.ok(await page.isDisabled('#miTest'));
  const track=state=>page.evaluate(s=>onLumaTrack(1,s,'demo','蓝调时刻',1400,43636,false),state);
  await track('playing');assert.match(await page.textContent('#miPlayback'),/播放中/);
  await page.evaluate(()=>dispatchEvent(new Event('luma-background')));
  assert.equal(await page.evaluate(()=>calls.length),1);
  await page.evaluate(()=>dispatchEvent(new Event('luma-resume')));
  await tap('#miTest');assert.equal((await last())[0],'pause');await track('paused');
  await tap('#miTest');assert.equal((await last())[0],'play');await track('playing');
  await track('idle');
  await mode('auto');assert.deepEqual(await last(),['toggle',true]);await state(false,'denied');
  assert.equal(await selected(),'native');assert.ok(await page.isVisible('#miWarning'));
  await mode('auto');await state(true);assert.equal(await selected(),'auto');assert.deepEqual(await last(),['config',true,true,[],true]);
  assert.ok(!await page.isVisible('#miWarning'));await shot('mi-auto');
  await mode('clock');assert.equal(await selected(),'clock');assert.equal((await last())[4],false);
  assert.ok(!await page.isVisible('#miTrial'));assert.ok(!await page.isChecked('#systemMusic'));
  await mode('auto');assert.equal((await last())[4],true);
  assert.ok(await page.evaluate(()=>onLumaBack()));assert.equal(await page.textContent('#miSummary'),'智能切换');
  await tap('#settingsSheet .close');await tap('#musicButton');await tap('label:has(#systemMusic)');
  assert.equal((await last())[4],false);await tap('label:has(#systemMusic)');assert.equal((await last())[4],true);
  await page.reload();await state(true);await start();assert.equal(await selected(),'auto');
  assert.ok(await page.evaluate(()=>calls.every(c=>c[0]==='config')));
  await mode('native');assert.deepEqual(await last(),['toggle',false]);await state(false);assert.equal(await selected(),'native');
  await tap('#miBack');await page.evaluate(()=>window.protocol=0);await tap('#miEntry');
  assert.match(await page.textContent('#miProtocol'),/未检测/);assert.ok(await page.isVisible('#miTrial'));
  await tap('#miTest');await track('error');assert.match(await page.textContent('#miPlayback'),/失败/);
  await mode('off');assert.equal(await selected(),'off');assert.ok(!await page.isChecked('#systemMusic'));
  await mode('auto');await state(false,'denied');assert.equal(await selected(),'off');
  await mode('native');assert.ok(!await page.isVisible('#miWarning'));await tap('#miBack');
  for (const style of ['white','black','glow']) {
    await tap(`[data-style=${style}]`);await tap('#miEntry');
    assert.equal(await page.isVisible('#miTrial'),style==='glow');
    for(const [width,height] of [[320,620],[393,853],[853,393],[1024,768]]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(()=>{
        const sheet=document.querySelector('#settingsSheet');
        return sheet.scrollWidth<=sheet.clientWidth+1 && [...document.querySelectorAll('#miModes button')].every(b=>b.scrollWidth<=b.clientWidth+1);
      }));
    }
    await page.setViewportSize({width:393,height:853});await tap('#miBack');
  }
  await tap('#miEntry');await tap('#miDone');assert.ok(!await page.isVisible('#settingsSheet'));
  console.log('Xiaomi: protocol and fallback, 4 modes, permission denial, native trial playback, handoff, persistence, monochrome and rotation passed');
}
