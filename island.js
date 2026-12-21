'use strict';
// Never draw an island inside the clock. Xiaomi's system media UI and the
// optional Android overlay have separate lifetimes and permission models.
function createOutsideIsland(config,setBackground) {
  const native = window.LumaAndroid;
  if (typeof native?.setOutsideIsland !== 'function') return {sync(){},back(){return false}};
  const $ = id => document.getElementById(id);
  const toggle = $('outsideIsland'), info = $('outsideInfo');
  const xiaomi = native.isXiaomi?.() && typeof native.music === 'function';
  const dialog = $('settingsSheet'), panel = $('miPanel');
  const names = {native:'原生音乐岛',auto:'智能切换',clock:'悬浮时钟',off:'关闭'};
  let enabled = false, last = '', pending = null, scroll = 0;
  // Derive the mode from the two existing preferences. Never turn a saved
  // music preference into permission to draw over another app (or vice versa).
  function render() {
    const mode = config.systemMusic ? (enabled ? 'auto' : 'native') : (enabled ? 'clock' : 'off');
    $('miSummary').textContent = names[mode];
    for (const button of panel.querySelectorAll('[data-island]')) {
      button.setAttribute('aria-pressed',String(button.dataset.island===mode));
    }
    $('miTrial').hidden = !config.systemMusic || config.style !== 'glow';
    $('systemInfo').textContent = mode === 'auto' ? '智能切换已开启，播放时收起悬浮时钟' :
      mode === 'clock' ? '开启后切换到智能模式，播放时收起悬浮时钟' : '仅内置和本地音乐，是否上岛由系统决定';
    const hint = {
      native:'试播时请留意前置摄像头附近。如果只有媒体通知，可在系统设置中搜索“小米超级岛”。',
      auto:'检测到媒体播放时会收起悬浮时钟，不读取其他应用的歌名。暂停后稍候恢复。',
      clock:'这是应用外悬浮窗。返回时钟或锁屏后自动隐藏，不会替换系统超级岛。',
      off:'选择“原生音乐岛”即可试播。智能切换和悬浮时钟需要悬浮窗权限。'
    };
    $('miHint').textContent = config.systemMusic && config.style !== 'glow' ?
      '黑白样式不播放音乐。切换到流光样式后，可在这里试播。' : hint[mode];
  }
  function sync(now) {
    if (xiaomi) render();
    if (!enabled) return;
    // Send local day numbers, not stringified timestamps. Android can keep
    // counting and advance past midnight even while the WebView is paused.
    const calendar = LumaCalendar, day = calendar.today(now);
    const automatic = !!xiaomi && config.systemMusic;
    const key = JSON.stringify([day,config.hour24,config.withSeconds,config.countdown,config.customDate,config.customName,automatic]);
    if (key === last) return;
    const events = [];
    if (config.countdown === 'custom') {
      const date = calendar.parse(config.customDate);
      if (date !== null && date >= day) events.push([date,config.customName.trim() || '纪念日']);
    } else if (config.countdown !== 'off') {
      let start = day;
      for (let i=0;i<20;i++) {
        const next = calendar.upcoming(start).find(item => config.countdown === 'auto' || item.name === config.countdown);
        if (!next || next.date-day > 740) break;
        events.push([next.date,next.name]);
        start = next.date+1;
      }
    }
    native.updateIsland(config.hour24,config.withSeconds,JSON.stringify(events),automatic);
    last = key;
  }
  window.onLumaOutside = (on,reason) => {
    enabled = !!on;
    const warning = reason === 'denied' ? '请在系统设置中允许流光时钟显示悬浮窗' :
      reason === 'error' ? '系统未允许显示，请检查悬浮窗和后台运行设置' : '';
    if (pending && (enabled || warning)) {
      if (enabled) setBackground(pending === 'auto');
      pending = null;
    }
    $('miWarning').hidden = !warning;
    $('miWarning').textContent = warning;
    toggle.setAttribute('aria-checked',String(enabled));
    toggle.classList.toggle('on',enabled);
    info.textContent = enabled ? '离开时钟后在顶部显示，点开可关闭' :
      warning || '离开时钟后显示在屏幕顶端，需开启悬浮窗权限';
    if (!enabled) last = '';
    sync(new Date());
  };
  function back() {
    if (panel.hidden) return false;
    panel.hidden = true;
    $('settingsMain').hidden = false;
    dialog.setAttribute('aria-labelledby','settingsTitle');
    dialog.scrollTop = scroll;
    if (dialog.open) $('miEntry').focus({preventScroll:true});
    return true;
  }
  if (!xiaomi) {
    toggle.hidden = false;
    toggle.addEventListener('click',()=>native.setOutsideIsland(!enabled));
    return {sync,back};
  }
  $('miEntry').hidden = false;
  $('miEntry').addEventListener('click',()=>{
    scroll = dialog.scrollTop;
    const protocol = Number(native.islandProtocol?.()) || 0;
    $('miProtocol').classList.toggle('detected',protocol>=3);
    $('miProtocol').textContent = protocol>=3 ? `焦点通知协议 v${protocol} · 是否上岛由系统决定` :
      '未检测到超级岛协议，仍可试用系统媒体通知';
    $('settingsMain').hidden = true;
    panel.hidden = false;
    dialog.setAttribute('aria-labelledby','miTitle');
    dialog.scrollTop = 0;
    $('miBack').focus({preventScroll:true});
  });
  $('miModes').addEventListener('click',event=>{
    const mode = event.target.closest('[data-island]')?.dataset.island;
    if (!mode) return;
    $('miWarning').hidden = true;
    const overlay = mode === 'auto' || mode === 'clock';
    if (overlay && !enabled) {
      // A denied permission must not change the previous playback choice.
      pending = mode;
      native.setOutsideIsland(true);
      return;
    }
    pending = null;
    setBackground(mode === 'native' || mode === 'auto');
    if (!overlay && enabled) native.setOutsideIsland(false);
    else sync(new Date());
  });
  $('miBack').addEventListener('click',back);
  $('miDone').addEventListener('click',()=>{ back(); dialog.close() });
  dialog.addEventListener('cancel',event=>{ if (back()) event.preventDefault() });
  dialog.addEventListener('close',back);
  return {sync,back};
}
