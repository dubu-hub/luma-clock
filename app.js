'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const native = window.LumaAndroid;
  const modes = [...document.querySelectorAll('[data-mode]')];
  const keyName = 'luma.v1';
  const styles = [...document.querySelectorAll('[data-style]')];
  const themes = {
    极光: ['#39f4ff','#3688ff','#8955ff','#ec66ff'],
    深海: ['#58ffde','#22cfff','#3272ff','#749aff'],
    日落: ['#ffce75','#ff855e','#fe5179','#f881df'],
    星芋: ['#eab3ff','#b58aff','#7963ff','#5ca7ff'],
    青柠: ['#d9ff72','#59f59d','#15ceb8','#52e9ff']
  };
  const defaults = {mode:'roll',direction:'auto',style:'glow',theme:'极光',hour24:true,withSeconds:true,
    withDate:true,monoDate:false,withLunar:false,countdown:'off',customName:'',customDate:'',
    waves:true,neon:true,withMark:true,keepAwake:false,followMusic:false,systemMusic:false};
  const config = {...defaults};
  try {
    const saved = JSON.parse(localStorage.getItem(keyName));
    for (const key in config) if (typeof saved?.[key] === typeof config[key]) config[key] = saved[key];
  } catch { /* The clock also works without storage. */ }
  if (!styles.some(button=>button.dataset.style === config.style)) config.style = defaults.style;
  const isMono = () => config.style !== 'glow';
  const dateKey = () => isMono() ? 'monoDate' : 'withDate';
  if (!Object.prototype.hasOwnProperty.call(themes,config.theme)) config.theme = defaults.theme;
  if (!modes.some(button => config.mode === button.dataset.mode)) config.mode = defaults.mode;
  function save() {
    try { localStorage.setItem(keyName, JSON.stringify(config)) } catch {}
  }

  const directionButtons = [...document.querySelectorAll('[data-direction]')];
  if (!['auto','landscape','portrait'].includes(config.direction)) config.direction = 'auto';
  const layout = createLayout(config);
  let toyHost, toyImmersive = false;
  async function requestToyMode(mode) {
    try { await toyHost.setContainerMode(mode) }
    catch { notify('当前容器不支持切换，已保留时钟布局') }
  }
  function chooseDirection(direction) {
    config.direction = direction;
    for (const button of directionButtons) {
      const selected = button.dataset.direction === direction;
      button.setAttribute('aria-pressed',String(selected));
      button.title = selected ? '恢复自动旋转' : button.textContent;
    }
    layout();
    if (native) native.setOrientation(direction);
    else if (toyHost) {
      requestToyMode(direction === 'landscape' ? {orientation:direction,immersive:true} : {orientation:direction});
    } else {
      try {
        if (direction === 'auto') screen.orientation?.unlock?.();
        else screen.orientation?.lock?.(direction).catch(() => {});
      } catch { /* Sandboxed previews can deny orientation locks. CSS still works. */ }
    }
  }
  let toastTimer;
  function notify(text, delay = 1700) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.add('show');
    toastTimer = setTimeout(() => $('toast').classList.remove('show'),delay);
  }
  directionButtons.forEach(button => button.addEventListener('click',() => {
    const next = button.dataset.direction === config.direction ? 'auto' : button.dataset.direction;
    chooseDirection(next);
    save();
    notify(next === 'auto' ? '已恢复自动布局' : `已切换到${button.textContent}布局，再点恢复自动`);
  }));
  chooseDirection(config.direction);

  const draw = createClock();
  const sound = createSound(config,save);
  function setBackground(enabled) {
    if (config.systemMusic === enabled) return;
    config.systemMusic = $('systemMusic').checked = enabled;
    sound.systemChanged();
    save();
  }
  const outside = createOutsideIsland(config,setBackground);
  const lights = createLights(sound.sample);
  const two = n => String(n).padStart(2,'0');
  const countdown = createCountdown(config,() => { save(); refresh(false) });
  let timer, day;
  function refresh(animate = true, preview = false) {
    const now = new Date();
    const hour = config.hour24 ? now.getHours() : (now.getHours()%12 || 12);
    const parts = [hour,now.getMinutes(),now.getSeconds()].map(two);
    const dateChanged = day !== now.toDateString();
    if (dateChanged) {
      day = now.toDateString();
      $('date').textContent = `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日`;
      $('weekday').textContent = '星期' + '日一二三四五六'[now.getDay()];
    }
    $('period').hidden = config.hour24;
    if (dateChanged || !animate) {
      const lunar = config.withLunar && LumaCalendar.lunar(LumaCalendar.today(now));
      $('lunarDate').textContent = lunar || '';
      $('lunarLine').hidden = !lunar;
      $('solarLine').hidden = config.hour24 && !config[dateKey()];
      $('calendar').hidden = $('solarLine').hidden && !lunar;
    }
    countdown.update(now,dateChanged || !animate);
    if (dateChanged || !animate) outside.sync(now);
    $('period').textContent = now.getHours() < 12 ? 'AM' : 'PM';
    $('time').dateTime = [now.getHours(),now.getMinutes(),now.getSeconds()].map(two).join(':');
    $('time').setAttribute('aria-label', parts.slice(0,config.withSeconds ? 3 : 2).join(':') + (config.hour24 ? '' : ' '+$('period').textContent));
    if (!animate || dateChanged) layout();
    draw(parts.join(''),animate ? config.mode : null,preview);
    // Resync to the next wall-clock boundary; a suspended tab never accumulates drift.
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(refresh,1005 - (Date.now()%1000));
  }

  function changeMode(index, preview = true) {
    index = (index + modes.length) % modes.length;
    config.mode = modes[index].dataset.mode;
    stage.classList.toggle('paper-flip',config.mode === 'flip');
    $('modes').style.setProperty('--mode',index);
    modes.forEach((el,i) => el.setAttribute('aria-pressed',String(i === index)));
    if (preview) { save(); refresh(true,true) }
  }
  const modeIndex = () => modes.findIndex(el => el.dataset.mode === config.mode);
  modes.forEach((el,i) => el.addEventListener('click',() => changeMode(i)));
  changeMode(modeIndex(),false);

  function selectStyle(style) {
    if (config.style === style) return;
    if (!isMono() && style !== 'glow') sound.pause();
    config.style = style;
    apply();
    save();
  }
  // Use the clock's own figures in all three miniature faces.
  const mini = '<svg viewBox="0 0 356 120" fill="currentColor" aria-hidden="true">' +
    [1,0,0,8].map((value,i) => '<path fill-rule="evenodd" transform="translate(' + [0,80,196,276][i] + ' 0)" d="' + figures[value] + '"/>').join('') +
    '<circle cx="178" cy="39" r="8"/><circle cx="178" cy="81" r="8"/></svg>';
  for (const button of styles) {
    button.querySelector('.preview').innerHTML = mini;
    button.addEventListener('click',()=>selectStyle(button.dataset.style));
  }
  $('invertButton').addEventListener('click',()=>selectStyle(config.style === 'white' ? 'black' : 'white'));

  function apply() {
    const root = document.documentElement;
    const mono = isMono(), light = config.style === 'white';
    const palette = themes[config.theme];
    root.classList.toggle('mono',mono);
    root.classList.toggle('light',light);
    document.querySelector('meta[name=theme-color]').content = mono ? (light ? '#ffffff' : '#000000') : '#040610';
    $('musicButton').hidden = mono;
    $('invertButton').hidden = !mono;
    const title = light ? '切换为黑底白字' : '切换为白底黑字';
    $('invertButton').title = title;
    $('invertButton').setAttribute('aria-label',title);
    for (let i=0;i<4;i++) root.style.setProperty('--'+'abcd'[i],mono ? 'var(--paper)' : palette[i]);
    for (const button of styles) button.setAttribute('aria-pressed',String(button.dataset.style === config.style));
    for (const button of $('themes').children) button.setAttribute('aria-pressed',String(button.dataset.theme === config.theme));
    $('withDate').checked = config[dateKey()];
    const neon = !mono && config.neon, waves = !mono && config.waves;
    for (const [name,show] of Object.entries({sec:config.withSeconds,date:config[dateKey()],neon,waves,mark:config.withMark})) {
      stage.classList.toggle('no-'+name,!show);
    }
    refresh(false);
    sound.setGlow(!mono);
    lights(palette,neon,waves,!mono);
  }
  for (const [title,palette] of Object.entries(themes)) {
    const el = document.createElement('button');
    el.dataset.theme = title;
    el.innerHTML = `<i style="background:linear-gradient(128deg,${palette.join(',')})"><svg class="icon"><use href="#tick"/></svg></i>${title}`;
    el.addEventListener('click',() => { config.theme = title; apply(); save() });
    $('themes').append(el);
  }
  for (const toggle of document.querySelectorAll('input[role=switch]')) {
    toggle.checked = config[toggle.id];
    toggle.addEventListener('change',() => {
      const key = toggle.id === 'withDate' ? dateKey() : toggle.id;
      if (key === 'systemMusic') {
        setBackground(toggle.checked);
        outside.sync(new Date());
        return;
      }
      config[key] = toggle.checked;
      if (toggle.id === 'keepAwake') wake();
      else apply();
      save();
    });
  }
  apply();

  let sentinel, requesting = false;
  async function wake() {
    if (native) {
      native.keepScreenOn(config.keepAwake && !document.hidden);
      return;
    }
    if (!navigator.wakeLock) {
      $('keepAwake').disabled = true;
      $('keepAwake').checked = false;
      $('wakeInfo').hidden = false;
      $('wakeInfo').textContent = window.isSecureContext ? '当前浏览器不支持' : '请使用 HTTPS 或 localhost 打开';
      return;
    }
    if (!config.keepAwake || document.hidden) {
      $('wakeInfo').hidden = true;
      const old = sentinel;
      sentinel = null;
      await old?.release();
      return;
    }
    if (sentinel || requesting) return;
    requesting = true;
    try {
      const lease = await navigator.wakeLock.request('screen');
      if (!config.keepAwake || document.hidden) return await lease.release();
      sentinel = lease;
      $('wakeInfo').hidden = true;
      lease.addEventListener('release',() => {
        if (sentinel === lease) {
          sentinel = null;
          $('wakeInfo').textContent = '系统已暂停常亮，可重新开启';
          $('wakeInfo').hidden = false;
        }
      });
    } catch {
      $('wakeInfo').textContent = '系统未允许常亮，请检查省电设置';
      $('wakeInfo').hidden = false;
      config.keepAwake = $('keepAwake').checked = false;
      save();
    } finally { requesting = false }
  }
  wake();
  document.addEventListener('visibilitychange', () => { wake(); refresh(false) });
  window.addEventListener('pageshow',() => refresh(false));
  window.addEventListener('luma-resume',() => refresh(false));

  for (const id of ['music','settings']) {
    const dialog = $(id+'Sheet');
    $(id+'Button').addEventListener('click',() => { dialog.showModal(); dialog.scrollTop = 0 });
    dialog.querySelector('.close').addEventListener('click',() => dialog.close());
    dialog.addEventListener('click',event => { if (event.target === dialog) dialog.close() });
    const handle = dialog.querySelector('.handle');
    let startY;
    handle.addEventListener('pointerdown',event => { startY = event.clientY; handle.setPointerCapture(event.pointerId) });
    handle.addEventListener('pointerup',event => { if (event.clientY - startY > 38) dialog.close() });
  }

  let fullFallback = false;
  const fullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;
  function controls(hide) {
    if (stage.classList.contains('immersive') === hide) return;
    animateLayout(() => stage.classList.toggle('immersive',hide));
    document.querySelectorAll('.chrome').forEach(el => el.inert = hide);
    if (!hide) $('toast').classList.remove('show');
  }
  function animateLayout(change) {
    const sections = [...document.querySelectorAll('.clock,.visual')];
    const before = sections.map(el => el.getBoundingClientRect());
    change?.();
    layout();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      sections.forEach((el,index) => {
        el.getAnimations().forEach(animation => animation.cancel());
        const a = before[index], b = el.getBoundingClientRect();
        if (!b.height || !el.animate) return;
        const dy = a.top + a.height/2 - b.top - b.height/2;
        el.animate([
          {transform:`translate(-50%, -50%) translateY(${dy}px) scale(${a.width/b.width},${a.height/b.height})`},
          {transform:'translate(-50%, -50%)'}
        ], {duration:550, easing:'cubic-bezier(.22,1.07,.32,1)'});
      });
    }
  }
  function fullIcon() {
    const on = fullscreen() || fullFallback || toyImmersive;
    const label = on ? '退出全屏' : '进入全屏';
    $('fullButton').title = label;
    $('fullButton').setAttribute('aria-label',label);
    $('fullButton').querySelector('use').setAttribute('href',on ? '#shrink' : '#expand');
  }
  function syncFull() {
    fullFallback = false;
    fullIcon();
    controls(!!fullscreen());
  }
  document.addEventListener('fullscreenchange',syncFull);
  document.addEventListener('webkitfullscreenchange',syncFull);
  if (!native) watchToyContainer((toy,state) => {
    layout();
    // Requesting a mode doesn't guarantee it changed. Trust the host state.
    if (typeof toy.setContainerMode === 'function') {
      toyHost = toy;
      toyImmersive = !!state.immersive;
      fullFallback = false;
      fullIcon();
    }
  });
  async function toggleFull() {
    if (native) {
      controls(true);
      notify('轻点屏幕显示控制栏');
      return;
    }
    if (fullscreen()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    if (toyHost) {
      controls(!toyImmersive);
      if (!toyImmersive) notify('轻点屏幕显示控制栏');
      return requestToyMode({immersive:!toyImmersive});
    }
    if (fullFallback) return syncFull();
    const root = document.documentElement;
    try {
      const enter = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!enter) throw new Error('standalone');
      await enter.call(root,{ navigationUI:'hide' });
    } catch {
      fullFallback = true;
      fullIcon();
    }
    controls(true);
    const home = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
    notify(fullFallback && !home ? (ios ? '轻点屏幕显示控制栏。也可在 Safari 中分享，添加到主屏幕后打开。' : '已隐藏控制栏，轻点屏幕可恢复。浏览器未允许全屏。') : '轻点屏幕显示控制栏', fullFallback ? 3800 : 1900);
  }
  $('fullButton').addEventListener('click',toggleFull);

  if (native) window.onLumaBack = () => {
    const dialog = document.querySelector('dialog[open]');
    if (dialog && (countdown.back() || outside.back())) return true;
    if (dialog) dialog.close();
    else if (stage.classList.contains('immersive')) controls(false);
    else return false;
    return true;
  };

  let start;
  stage.addEventListener('pointerdown',e => {
    start = e.isPrimary && e.button === 0 && !e.target.closest('button,nav,#modes') ? [e.clientX,e.clientY] : null;
  });
  stage.addEventListener('pointercancel',() => { start = null });
  stage.addEventListener('pointerup',e => {
    if (!start) return;
    const dx = e.clientX - start[0], dy = e.clientY - start[1];
    start = null;
    if (Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.4) changeMode(modeIndex() + (dx<0 ? 1 : -1));
    else if (Math.hypot(dx,dy)<10) controls(!stage.classList.contains('immersive'));
  });
  document.addEventListener('keydown',e => {
    if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') changeMode(modeIndex()+(e.key === 'ArrowRight' ? 1 : -1));
    if (e.key === 'Escape' && !fullscreen()) syncFull();
    if (e.key.toLowerCase() === 'f') toggleFull();
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); controls(!stage.classList.contains('immersive')) }
  });
  // Give first-time users a chance to discover the controls. Do not hide
  // the strip while the user is interacting with it or reading a dialog.
  if (isMono()) {
    const timer = setTimeout(() => {
      if (isMono() && !document.querySelector('dialog[open]') && !document.hidden) controls(true);
    },4500);
    for (const type of ['keydown','pointerdown']) {
      document.addEventListener(type,() => clearTimeout(timer),{once:true});
    }
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && document.querySelector('link[rel=manifest]')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
