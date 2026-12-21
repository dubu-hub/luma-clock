// Verify the WebView end of the phone playback bridge without microphone access.
// Usage: node tools/verify-phone.cjs [assets/clock.html] [optional preview folder]
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const {resolve,join} = require('node:path');
const assert = require('node:assert/strict');
(async()=>{
  const browser = await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  try {
    const file=pathToFileURL(resolve(process.argv[2] || '流光时钟.html')).href;
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.addInitScript(()=>{
      window.requests=[];
      window.LumaAndroid={keepScreenOn(){},setOrientation(){},followMusic(...args){requests.push(args)}};
      window.micCalls=0;
      if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=async()=>{window.micCalls++;throw new DOMException('denied','NotAllowedError')};
    });
    await page.goto(file);
    const tap=sel=>page.locator(sel).tap();
    const signal=(...args)=>page.evaluate(args=>onLumaPlayback(...args),args);
    const visible=sel=>page.locator(sel).isVisible();
    const pref=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('luma.v1')).followMusic);
    const last=()=>page.evaluate(()=>requests.at(-1));
    const shot=async name=>{if(process.argv[3])await page.screenshot({path:join(process.argv[3],name+'.png')})};
    assert.equal(await last(),undefined);
    await tap('#musicButton');await tap('#phoneAudio');
    assert.deepEqual(await last(),[1,true]);
    await signal(1,'denied');
    assert.equal(await page.getAttribute('#phoneAudio','aria-pressed'),'false');
    assert.match(await page.textContent('#soundStatus'),/权限/);
    await tap('#phoneAudio');await signal(2,'waiting');
    assert.equal(await pref(),true);
    assert.equal(await visible('#phoneMeter'),false);
    await shot('music-waiting');
    await signal(2,'playing',930,520,120);
    assert.equal(await visible('#phoneMeter'),true);
    assert.equal(await visible('#phoneIcon'),false);
    assert.equal(await visible('.playback'),false);
    const peak=await page.evaluate(async()=>{
      const bright=document.querySelector('.bright');let peak=0;
      for(let i=0;i<20;i++) {
        onLumaPlayback(2,'playing',i<7?950:120,i<7?90:720,i<7?170:260);
        await new Promise(requestAnimationFrame);
        peak=Math.max(peak,Number(bright.style.opacity));
      }
      return peak;
    });
    assert.ok(peak>.8,`bass peak ${peak}`);
    await shot('phone-music');
    await signal(2,'quiet');assert.match(await page.textContent('#soundStatus'),/频谱/);
    await signal(2,'waiting');assert.equal(await visible('#soundStatus'),false);
    await page.waitForTimeout(900);
    assert.ok(await page.locator('.bright').evaluate(b=>Number(b.style.opacity)<.67));
    await signal(2,'playing',700,210,400);
    await page.evaluate(()=>dispatchEvent(new Event('luma-background')));
    assert.equal(await visible('#phoneMeter'),false);
    await page.evaluate(()=>dispatchEvent(new Event('luma-resume')));
    await signal(2,'playing',800,170,400);
    assert.equal(await visible('#phoneMeter'),true);
    await page.reload();
    assert.deepEqual(await last(),[1,false]);
    await signal(1,'waiting');
    await tap('#settingsButton');await tap('[data-style=black]');
    assert.deepEqual(await last(),[0,false]);assert.equal(await pref(),true);
    await tap('[data-style=glow]');assert.deepEqual(await last(),[2,false]);
    await signal(2,'playing',650,80,500);
    await tap('#settingsSheet .close');await tap('#musicButton');await tap('#demo');
    assert.deepEqual(await last(),[0,false]);assert.equal(await pref(),false);
    await signal(2,'playing',800,800,800);
    assert.equal(await visible('#phoneMeter'),false);
    assert.equal(await visible('.playback'),true);
    await tap('#phoneAudio');await signal(3,'waiting');
    assert.ok(await page.locator('#demo').evaluate(el=>!el.classList.contains('on')));
    await page.setInputFiles('#file',resolve('assets/blue-hour.mp3'));
    assert.deepEqual(await last(),[0,false]);assert.equal(await pref(),false);
    await tap('#phoneAudio');await signal(4,'unsupported');
    assert.match(await page.textContent('#soundStatus'),/无法提供播放频谱/);
    assert.equal(await page.evaluate(()=>micCalls),0);
    await tap('#phoneAudio');await signal(5,'waiting');await tap('#listen');
    await page.waitForFunction(()=>micCalls===1);
    assert.deepEqual(await last(),[0,false]);
    await tap('#phoneAudio');await signal(6,'waiting');await tap('#phoneAudio');
    assert.equal(await pref(),false);
    await page.reload();assert.equal(await last(),undefined);
    const web=await browser.newPage();await web.goto(file);await web.locator('#musicButton').click();
    assert.equal(await web.locator('#phoneAudio').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('Simulated phone playback: permissions, beat response (peak '+peak+'), silence, restore, stale events, source changes and web fallback passed');
  } finally {await browser.close()}
})();
