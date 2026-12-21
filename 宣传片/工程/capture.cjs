// Offline plate renderer. Only the isolated, bundled copy of LUMA is loaded.
const fs = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = join(__dirname,'assets');
const target = join(root,'plates');
fs.mkdirSync(target,{recursive:true});
const styles=['极光','深海','日落','星芋','青柠'];
const modes=['roll','flip','fade','spring'];
const shots=[];
const shot=(key,props={})=>shots.push([key,props]);
shot('hero',{mode:'flip',chrome:true});
shot('face',{mode:'flip'});
shot('desk',{mode:'flip',wide:true,withDate:true,withLunar:true});
for (const style of ['black','white']) {
  shot(style,{style,withSeconds:false});
  shot(style+'bar',{style,withSeconds:false,chrome:true});
  shot(style+'desk',{style,wide:true,withSeconds:false});
}
for (let i=0;i<styles.length;i++) shot('tone'+i,{theme:styles[i]});
for (const mode of modes) shot(mode,{mode,chrome:true});
shot('crt',{wide:true});
shot('deck',{dialog:'music'});shot('play',{dialog:'play'});
const festive={mode:'flip',theme:'日落',withDate:true,withLunar:true,countdown:'春节'};
shot('choose',{...festive,countdown:'off',dialog:'holidays',date:'2027-02-05T23:59:49'});
shot('chosen',{...festive,dialog:'holidays',date:'2027-02-05T23:59:51'});
for(let i=0;i<=9;i++) shot('eve'+i,{...festive,date:i?`2027-02-05T23:59:${60-i}`:'2027-02-06T00:00:00'});
shot('album',{...festive,date:'2026-12-18T20:48:36',withSeconds:false,theme:'极光'});
const info={};
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 try {
 const ctx=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:390,height:844},deviceScaleFactor:3,reducedMotion:'reduce',hasTouch:true});
 const plate=async ([key,options])=>{
  const {chrome=false,wide=false,dialog=null,date='2026-12-18T08:00:00',...prefs}=options;
  const w=wide?844:390,h=wide?390:844;
  const page=await ctx.newPage();
  await page.setViewportSize({width:w,height:h});
  page.on('pageerror',e=>console.log(key,e.message));
  await page.addInitScript(({date,prefs})=>{
    const NativeDate=Date,at=new NativeDate(date).valueOf();
    window.Date=class extends NativeDate {constructor(...args){super(...(args.length?args:[at]))} static now(){return at}};
    localStorage.setItem('luma.v1',JSON.stringify({withMark:false,withDate:false,...prefs}));
  },{date,prefs});
  await page.goto(pathToFileURL(join(root,'LUMA-1.8.0.html')).href);
  await page.evaluate(({chrome,dialog})=>{
    const $=x=>document.querySelector(x);
    if(dialog==='holidays') {$('#settingsButton').click();$('#countdownButton').click()}
    else if(dialog){$('#musicButton').click();if(dialog==='play')$('#demo').click()}
    else if(!chrome) document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
    document.activeElement.blur();
  },{chrome,dialog});
  if(dialog==='play')await page.waitForFunction(()=>!document.querySelector('.playback').hidden);
  if(!dialog) await page.addStyleTag({content:'.digit .glyph, #wave, #trails, .paper-flip .digit::after { visibility:hidden !important; }'});
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  const layout=await page.evaluate(()=>{
    const box=e=>{if(!e)return null;let {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
    const items={};
    for(const sel of ['#wave','.neon','#time','#calendar','#countdown','#fullButton','#musicButton','#invertButton','#modes','#demo','#musicSheet','#settingsSheet','#countdownDone','[data-event="春节"]','.seconds']) items[sel]=box(document.querySelector(sel));
    const digits=[...document.querySelectorAll('.digit')].map(box),tabs=[...document.querySelectorAll('[data-mode]')].map(box);
    return {digits,tabs,items,palette:[...'abcd'].map(c=>getComputedStyle(document.documentElement).getPropertyValue('--'+c).trim()),lunar:document.querySelector('#lunarDate').innerText,countdownText:document.querySelector('#countdown').innerText};
  });
  if(key==='hero') fs.writeFileSync(join(target,'figures.json'),JSON.stringify(await page.evaluate(()=>figures)));
  await page.screenshot({path:join(target,key+'.png')});
  info[key]={w,h,chrome,wide,dialog,mode:'roll',style:'glow',...prefs,...layout};
  console.log(key,layout.lunar,layout.countdownText.replace(/\s+/g,' '));
  await page.close();
 };
 // Capture sequentially. A fresh page seeds its own display settings before the app starts.
 for (const s of shots)await plate(s);
 fs.writeFileSync(join(target,'layout.json'), JSON.stringify(info,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
