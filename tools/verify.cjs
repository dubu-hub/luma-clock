// Run after tools/portable.cjs. Optionally pass the HTML extracted from the APK.
// Requires Playwright and Edge.
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const {resolve} = require('node:path');
const assert = require('node:assert/strict');
const viewports = [
  [280,590,26,0,22,0],[300,532],[320,480,20,0,25,0],[320,568],[335,597],[360,640,32,0,20,0],
  [375,667],[390,844,47,0,34,0],[393,852,59,0,34,0],[412,915,36,0,24,0],[430,932,59,0,34,0],
  [480,960],[512,768],[515,726],[600,900,30,0,24,0],[640,360],[568,320,0,37,20,0],
  [667,375],[740,360,0,64,24,0],[740,360,0,0,24,64],[844,390,0,0,22,44],[844,390,0,44,22,0],[768,390,0,0,16,54],[844,390,0,47,21,47],
  [915,412,0,0,26,60],[932,430,0,60,21,0],[1024,460],[660,300,16,0,18,38],[720,720],
  [540,520,28,0,28,0],[768,1024,24,0,24,0],[820,1180],[800,1280,24,0,40,0],[1024,768],
  [1180,820,22,0,20,0],[1280,800,0,0,26,0],[1024,1366],[1366,1024],[1920,1080],[2560,1600]
];
async function testLayout(page, edition) {
  await page.emulateMedia({reducedMotion:'reduce'});
  const issues = [];
  let count = 0, maxCenterError = 0;
  for (const [width,height,...safe] of viewports) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(done)));
    const {failures,error} = await page.evaluate(safe => {
      let error = 0;
      const $ = query => document.querySelector(query);
      const rect = query => $(query).getBoundingClientRect();
      const bad = [];
      const rectInside = (r,s) => r.left >= s.left-.5 && r.right <= s.right+.5 && r.top >= s.top-.5 && r.bottom <= s.bottom+.5;
      const intersects = (a,b) => a.left < b.right && b.left < a.right && a.bottom > b.top && b.bottom > a.top;
      const toggle = (id,checked) => {if ($(id).checked !== checked) $(id).click()};
      const toolbar = show => {
        if ($('#stage').classList.contains('immersive') === show) document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
      };
      window.onLumaInsets(...safe.map(x=>x*devicePixelRatio));
      for (let test=0;test<4;test++) {
        toggle('#hour24',test===0 || test===2);
        toggle('#withDate',test<2);
        toggle('#withSeconds',test===0 || test===3);
        if ($('#waves')) toggle('#waves',test!==2);
        for (const show of [true,false]) {
          toolbar(show);
          const fail = (key,...details) => bad.push([test,show,key,...details]);
          const s=rect('#surface'), time=rect('#time'), date=rect('#calendar'), mark=rect('.watermark');
          const panel=rect('#stage'), countdown=rect('#countdown');
          if (countdown.width) {
            if (!rectInside(countdown,s) || intersects(countdown,time) || intersects(countdown,mark) ||
                (show && intersects(countdown,rect('#modes')))) fail('countdown');
            if (Math.abs(countdown.x+countdown.width/2-time.x-time.width/2)>.5) fail('countdown center');
            if ($('#countdown').scrollWidth>$('#countdown').clientWidth+1) fail('countdown overflow');
            if (!rect('#lunarLine').width) fail('lunar date hidden');
          }
          if(panel.width>=panel.height){
            const dx=Math.abs(time.x+time.width/2-panel.x-panel.width/2);
            const dy=Math.abs(time.y+time.height/2-panel.y-panel.height/2);
            error=Math.max(error,dx,dy);
            if(error>.5)fail('center',dx,dy);
          }
          if (!rectInside(time,s)||!time.width||!time.height) fail('time');
          if (date.width && (!rectInside(date,s)||intersects(date,time))) fail('date');
          if (!rectInside(mark,s)||intersects(mark,time)) fail('mark');
          if (show) {
            const nav = rect('nav'), dock = rect('#modes'), brand=rect('.brand');
            if(!rectInside(nav,s)||!rectInside(dock,s)||intersects(nav,brand))fail('nav',brand.right,nav.left,nav.right);
            if(intersects(nav,date)||intersects(nav,time)||intersects(dock,time)||intersects(dock,mark))fail('overlap');
            for(const button of document.querySelectorAll('[data-mode]'))if(button.scrollWidth>button.clientWidth+1)fail('modes');
          }
        }
      }
      toolbar(true);
      return {failures:bad,error};
    },safe);
    maxCenterError=Math.max(maxCenterError,error);
    if (failures.length) issues.push({width,height,failures:failures.slice(0,3)});
    count+=8;
  }
  console.log(edition, count,'layout combinations checked, maximum center offset:',maxCenterError);
  assert.deepEqual(issues,[]);
}
async function testAnimation(page, edition) {
  const flip = () => page.evaluate(()=>document.querySelector('[data-mode=flip]').click());
  const slots = () => page.evaluate(()=>[...document.querySelectorAll('.digit')].map(el=>[el.dataset.value,el.childElementCount,el.querySelectorAll('.slice').length]));
  await page.clock.setFixedTime(new Date('2026-12-17T23:59:59+08:00'));
  await page.evaluate(()=>window.dispatchEvent(new Event('luma-resume')));
  const old=await slots();
  assert.equal(await page.locator('.digit').first().evaluate(el=>getComputedStyle(el,'::after').content),'none');
  assert.equal(old.map(s=>s[0]).join(''),'235959');
  await page.clock.setFixedTime(new Date('2026-12-18T00:00:00+08:00'));
  // Seek every staggered flap to just after handover. No old outline can be present.
  const result=await page.evaluate(async()=>{
    const digits=[...document.querySelectorAll('.digit')];
    const previous=digits.map(el=>el.querySelector('path').getAttribute('d'));
    document.querySelector('[data-mode=flip]').click();
    const start=digits.map(el=>el.childElementCount);
    if (digits.some(el=>getComputedStyle(el,'::after').content==='none'||!getComputedStyle(el,'::before').backgroundImage.includes('url('))) throw new Error('Missing paper or crease');
    const hinges=[];
    digits.forEach((el,i)=>{
      const hinge = el.children[2].getAnimations()[0];
      hinges.push(hinge.finished);
      for(const animation of el.getAnimations({subtree:true})) animation.currentTime=164+i*23;
    });
    const visibleOld=digits.some(el=>[el.children[1],el.children[2]].some(node=>Number(getComputedStyle(node).opacity)>0));
    if(visibleOld) throw new Error('A departing flap is still visible after handover');
    await Promise.all(hinges);
    return {start,oldPaths:digits.filter((el,i)=>[...el.querySelectorAll('path')].some(p=>p.getAttribute('d')===previous[i])).length};
  });
  assert.deepEqual(result.start,[4,4,4,4,4,4]); assert.equal(result.oldPaths,0);
  await page.waitForFunction(()=>document.querySelectorAll('.slice').length===0,null,{timeout:1300});
  assert.deepEqual(await slots(),Array(6).fill(['0',1,0]));
  await page.evaluate(()=>{for(const mode of ['flip','fade','roll','flip','spring','flip'])document.querySelector(`[data-mode=${mode}]`).click()});
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(150);
  assert.deepEqual(await slots(),Array(6).fill(['0',1,0]));
  await flip(); await page.evaluate(()=>window.dispatchEvent(new Event('luma-background')));
  assert.deepEqual(await slots(),Array(6).fill(['0',1,0]));
  await flip(); await page.evaluate(()=>document.querySelectorAll('.digit').forEach(d=>d.getAnimations({subtree:true}).at(-1).cancel()));
  await page.waitForTimeout(110);
  assert.deepEqual(await slots(),Array(6).fill(['0',1,0]));
  await page.locator('[data-direction=portrait]').tap();
  assert.equal(await page.evaluate(()=>window.requested),'portrait');
  await page.locator('[data-direction=portrait]').tap();
  assert.equal(await page.evaluate(()=>window.requested),'auto');
  console.log(edition,'midnight, hinge, cleanup, interruption and rotation checks passed');
}
async function testCalendar(page) {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const tap = sel=>page.locator(sel).tap();
  const text = sel=>page.locator(sel).textContent();
  const show = sel=>page.locator(sel).isVisible();
  const open = async()=>{await tap('#settingsButton');await tap('#countdownButton')};
  const choose = async name=>{await open();await tap(`[data-event="${name}"]`);await tap('#countdownDone')};
  const setTime = async value=>{
    await page.clock.setFixedTime(new Date(value+'+08:00'));
    await page.evaluate(()=>window.dispatchEvent(new Event('luma-resume')));
  };
  assert.equal(await show('#lunarLine'),false);
  assert.equal(await show('#countdown'),false);
  await setTime('2027-02-05T23:59:59');
  await tap('#settingsButton');await tap('label:has(#withLunar)');await tap('#countdownButton');
  assert.equal(await page.locator('#holidayGrid button').count(),18);
  await tap('[data-event="春节"]');await tap('#countdownDone');
  assert.equal(await text('#eventLabel'),'距春节');
  assert.equal(await text('#eventClock'),'00:00:01');
  await setTime('2027-02-06T00:00:00');
  assert.equal(await text('#lunarDate'),'农历正月初一');
  assert.equal(await text('#eventLabel'),'今天是春节');
  assert.equal(await text('#eventClock'),'');
  await setTime('2027-02-07T12:00:00');
  assert.equal(await text('#eventDays'),'352 天');
  assert.equal(await text('#eventClock'),'12:00:00');
  await setTime('2028-06-23T12:00:00');
  assert.equal(await text('#lunarDate'),'农历闰五月初一');
  const dates=await page.evaluate(()=>{
    const c=LumaCalendar, events=c.upcoming(c.parse('2027-01-01'));
    return ['除夕','元宵节','清明节','端午节','中秋节','冬至'].map(n=>c.iso(events.find(e=>e.name===n).date));
  });
  assert.deepEqual(dates,['2027-02-05','2027-02-20','2027-04-05','2027-06-09','2027-09-15','2027-12-22']);
  await setTime('2026-12-31T23:59:59');await choose('auto');
  assert.equal(await text('#eventLabel'),'距元旦');
  await setTime('2027-01-01T00:00:00');assert.equal(await text('#eventLabel'),'今天是元旦');
  await setTime('2027-01-02T00:00:00');assert.equal(await text('#eventLabel'),'距除夕');
  await open();await tap('[data-event="custom"]');
  await page.locator('#eventDate').fill('2026-12-25');
  assert.ok(await page.locator('#countdownDone').isDisabled());
  await page.locator('#eventName').fill('家人的生日');
  await page.locator('#eventDate').fill('2027-01-04');
  await tap('#countdownDone');await page.reload();
  assert.equal(await text('#eventLabel'),'距家人的生日');
  assert.equal(await text('#eventDays'),'2 天');
  assert.equal(await show('#lunarLine'),true);
  await tap('#settingsButton');await tap('label:has(#withDate)');await tap('label:has(#withSeconds)');
  await tap('#countdownButton');await tap('[data-event="off"]');
  assert.ok(await page.evaluate(()=>onLumaBack()));
  assert.equal(await show('#settingsMain'),true);
  await tap('#settingsSheet .close');
  assert.equal(await text('#eventClock'),'');
  assert.equal(await show('#solarLine'),false);
  assert.equal(await show('#lunarLine'),true);
  await setTime('2027-01-04T21:39:00');assert.equal(await text('#eventLabel'),'今天是家人的生日');
  await setTime('2027-01-05T00:00:00');assert.equal(await show('#countdown'),false);
  assert.equal(await text('#countdownSummary'),'已结束');
  await choose('off');
  await tap('#settingsButton');await tap('label:has(#withLunar)');await tap('#settingsSheet .close');
  await setTime('2026-12-17T20:48:36');
  console.log('Lunar leap month, Spring Festival, New Year, custom date, persistence and expiry checks passed');
}

async function testAppearance(page) {
  const colors=()=>page.evaluate(()=>[getComputedStyle(document.querySelector('#stage')).backgroundColor,getComputedStyle(document.querySelector('.digit path')).fill]);
  const black='rgb(0, 0, 0)',white='rgb(255, 255, 255)';
  const tap=selector=>page.locator(selector).tap();
  await tap('#settingsButton');
  await tap('[data-theme="日落"]');
  await tap('[data-style=black]');
  assert.deepEqual(await colors(),[black,white]);
  assert.equal(await page.locator('#musicButton').isVisible(),false);
  assert.equal(await page.locator('#calendar').isVisible(),false);
  await tap('#markOption');
  assert.equal(await page.locator('.watermark').isVisible(),false);
  await tap('#markOption');
  await tap('#settingsSheet .close');
  await tap('#invertButton');
  assert.deepEqual(await colors(),[white,black]);
  await page.reload();
  assert.deepEqual(await colors(),[white,black]);
  await tap('#settingsButton');
  await tap('[data-style=glow]');
  assert.equal(await page.locator('#musicButton').isVisible(),true);
  assert.equal(await page.locator('#calendar').isVisible(),true);
  assert.equal(await page.getAttribute('[data-theme="日落"]','aria-pressed'),'true');
  assert.ok((await colors())[1].includes('ink-0'));
  await tap('#settingsSheet .close');
  console.log('Style switching, monochrome colors, date, watermark and persisted settings passed');
}
(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,timezoneId:'Asia/Shanghai'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4500);
    await page.addInitScript(()=>{window.LumaAndroid={setOrientation(d){window.requested=d},keepScreenOn(){}}});
    await page.clock.setFixedTime(new Date('2026-12-17T23:59:59+08:00'));
    await page.goto(pathToFileURL(resolve(process.argv[2]||'流光时钟.html')).href);
    // Wait for actual paints before seeking animations. In headless Edge the
    // GPU compositor can initialize substantially later than the load event.
    await page.evaluate(async()=>{
      await document.fonts.ready;
      for(let i=0;i<6;i++) await new Promise(requestAnimationFrame);
    });
    await testAnimation(page,'clock');
    await testAppearance(page);
    await testCalendar(page);
    for(const details of [false,true]) {
      if(details) {
        await page.setViewportSize({width:390,height:844});
        await page.evaluate(()=>{
          window.onLumaInsets(0,0,0,0);
          document.querySelector('#withLunar').click();
          document.querySelector('#settingsButton').click();
          document.querySelector('#countdownButton').click();
          document.querySelector('[data-event=custom]').click();
          document.querySelector('#eventName').value='我们一家人的第一次旅行';
          document.querySelector('#eventDate').value='2032-01-31';
          document.querySelector('#eventDate').dispatchEvent(new Event('input'));
          document.querySelector('#countdownDone').click();
        });
        assert.equal(await page.locator('#countdown').isVisible(),true);
      }
      for(const style of ['glow','black','white']) {
        await page.evaluate(style=>document.querySelector('[data-style='+style+']').click(),style);
        assert.equal(await page.getAttribute('[data-style='+style+']','aria-pressed'),'true');
        await testLayout(page,style+(details ? ' + lunar + countdown' : ''));
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  } finally {await browser.close()}
})();
