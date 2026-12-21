'use strict';
function createCountdown(config,commit) {
  const $ = id => document.getElementById(id);
  const calendar = LumaCalendar;
  const dialog = $('settingsSheet'), panel = $('countdownPanel');
  const grid = $('holidayGrid'), name = $('eventName'), input = $('eventDate');
  const line = $('countdown'), label = $('eventLabel'), days = $('eventDays'), clock = $('eventClock');
  const native = window.LumaAndroid;
  const hasTimer = typeof native?.requestFestivalTimer === 'function';
  const send = $('timerSend'), test = $('timerTest'), result = $('timerResult');
  let today, holidays, target, selection, scroll, fromMi, draft;
  let requestId = 0, pending = 0;
  const two = n => String(n).padStart(2,'0');
  const hms = seconds => [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(two).join(':');

  function resolve(choice,customName,customDate) {
    if (choice === 'custom') {
      const date = calendar.parse(customDate);
      return date === null ? null : {name:customName.trim() || '纪念日',date};
    }
    return choice === 'auto' ? holidays[0] : holidays.find(item=>item.name===choice);
  }
  function buildGrid() {
    input.min = calendar.iso(today);
    grid.replaceChildren();
    for (const holiday of holidays) {
      const button = document.createElement('button');
      button.dataset.event = holiday.name;
      button.textContent = holiday.name;
      const date = document.createElement('small');
      date.textContent = holiday.date===today ? '今天' : calendar.pretty(holiday.date);
      button.append(date);
      grid.append(button);
    }
  }
  // The system clock receives a single, explicitly confirmed snapshot of the
  // selection, independent of the saved display options and the seconds toggle.
  function renderTimer(now) {
    if (!hasTimer || panel.hidden) return;
    const end = draft && calendar.midnight(draft.date);
    const seconds = draft ? Math.ceil((end-now.getTime())/1000) : 0;
    let hint;
    if (!draft) hint = selection==='off' ? '节日前 24 小时可用' : '请先选择有效日期';
    else if (seconds<=0) hint = draft.date===calendar.today(now) ? '今天的零点已过' : '日期已过';
    else if (seconds>86400) {
      const start = new Date(end-86400000);
      const date = calendar.today(start);
      hint = calendar.pretty(date, start.getFullYear()!==now.getFullYear())+' '+two(start.getHours())+':'+two(start.getMinutes())+' 起可用';
    } else hint = '还剩 '+hms(seconds);
    if ($('timerHint').textContent!==hint) $('timerHint').textContent = hint;
    send.disabled = !!pending || seconds<=0 || seconds>86400;
    test.disabled = !!pending;
  }
  if (hasTimer) {
    $('festivalTimer').hidden = false;
    if (native.isXiaomi?.()) {
      $('miFestival').hidden = false;
      $('timerNote').textContent = '到点可能响铃，系统决定是否上超级岛。';
      $('miFestivalEntry').addEventListener('click',()=>openPanel(true));
    }
    window.onLumaFestivalTimer = (id,message) => {
      if (!pending || id!==pending) return;
      pending = 0;
      result.textContent = message;
      result.hidden = !message;
      renderTimer(new Date());
    };
    function request(trial) {
      if (pending || panel.hidden || !dialog.open || document.hidden) return;
      const now = new Date();
      renderTimer(now);
      if (!trial && send.disabled) return;
      result.hidden = true;
      pending = ++requestId;
      send.disabled = test.disabled = true;
      try {
        native.requestFestivalTimer(trial ? 0 : draft.date,trial ? '' : draft.name,trial,pending);
      } catch {
        window.onLumaFestivalTimer(pending,'无法打开系统时钟，请在时钟应用中手动设置。');
      }
    }
    send.addEventListener('click',()=>request(false));
    test.addEventListener('click',()=>request(true));
  }
  function preview() {
    const custom = selection === 'custom';
    const event = resolve(selection,name.value,input.value);
    draft = event;
    result.hidden = true;
    if (hasTimer) renderTimer(new Date());
    $('customFields').hidden = !custom;
    for (const button of panel.querySelectorAll('[data-event]')) {
      button.setAttribute('aria-pressed',String(button.dataset.event===selection));
    }
    let hint;
    const valid = selection==='off' || (event && event.date>=today);
    if (selection==='off') hint = '选择下方节日，或自动倒数到最近的节日。';
    else if (!event) hint = custom ? '请选择日期，名称留空时显示为“纪念日”。' : '该年份暂无数据，请选择其他节日。';
    else if (!valid) hint = '日期已过，请选择今天或以后的日期。';
    else {
      const title = selection==='auto' ? '自动切换 · '+event.name : event.name;
      hint = title+' · '+calendar.pretty(event.date,true)+(event.date===today ? ' · 今天' : '');
    }
    $('eventHint').textContent = hint;
    $('countdownDone').disabled = !valid;
  }
  function openPanel(viaMi) {
    scroll = dialog.scrollTop;
    fromMi = viaMi;
    selection = config.countdown;
    name.value = config.customName;
    input.value = config.customDate;
    buildGrid();
    $(viaMi ? 'miPanel' : 'settingsMain').hidden = true;
    panel.hidden = false;
    preview();
    $('countdownBack').setAttribute('aria-label',viaMi ? '返回小米超级岛' : '返回时钟设置');
    dialog.setAttribute('aria-labelledby','countdownTitle');
    dialog.scrollTop = 0;
    $('countdownBack').focus({preventScroll:true});
  }
  $('countdownButton').addEventListener('click',()=>openPanel(false));
  panel.addEventListener('click',e=>{
    const button = e.target.closest('[data-event]');
    if (!button) return;
    selection = button.dataset.event;
    preview();
    if (selection==='custom' || (hasTimer && !send.disabled)) dialog.scrollTop=0;
  });
  for (const field of [name,input]) field.addEventListener('input',preview);
  function back() {
    if (panel.hidden) return false;
    panel.hidden = true;
    const toMi = fromMi && dialog.open;
    $(toMi ? 'miPanel' : 'settingsMain').hidden = false;
    dialog.setAttribute('aria-labelledby',toMi ? 'miTitle' : 'settingsTitle');
    dialog.scrollTop = scroll;
    if (dialog.open) $(toMi ? 'miFestivalEntry' : 'countdownButton').focus({preventScroll:true});
    return true;
  }
  $('countdownBack').addEventListener('click',back);
  dialog.addEventListener('cancel',e=>{ if (back()) e.preventDefault() });
  dialog.addEventListener('close',back);
  $('countdownDone').addEventListener('click',()=>{
    config.countdown = selection;
    if (selection==='custom') {
      config.customName = name.value.trim();
      config.customDate = input.value;
    }
    back();
    dialog.close();
    commit();
  });

  // The existing clock tick is the only timer. Rebuild the target at midnight,
  // on resumption or after a setting changes. Never read layout on normal ticks.
  function update(now,reset) {
    if (reset) {
      const date = calendar.today(now);
      if (today!==date) {
        today=date;
        holidays=calendar.upcoming(today);
        if (!panel.hidden) { buildGrid(); preview() }
      }
      target = resolve(config.countdown,config.customName,config.customDate);
      const expired = target && target.date<today;
      line.hidden = !target || expired;
      $('countdownSummary').textContent = expired ? '已结束' : !target ? '关闭' :
        config.countdown==='auto' ? '最近 · '+target.name : target.name;
      days.textContent = clock.textContent = '';
      if (line.hidden) target = null;
      else {
        const isToday = target.date===today;
        label.textContent = isToday ? '今天是'+target.name : '距'+target.name;
        if (isToday || !config.withSeconds) {
          if (!isToday) days.textContent = (target.date-today)+' 天';
          target = null;
        }
      }
    }
    if (hasTimer && !panel.hidden) renderTimer(now);
    if (!target) return;
    const seconds = Math.max(0,Math.ceil((calendar.midnight(target.date)-now.getTime())/1000));
    const whole = Math.floor(seconds/86400);
    const text = whole ? whole+' 天' : '';
    if (days.textContent !== text) days.textContent = text;
    clock.textContent = hms(seconds%86400);
  }
  return {update,back};
}
