'use strict';
// The Toy build loads the SDK asynchronously so a missing bridge can't block
// the clock. Both #surface and the dialogs use the same root insets.
function watchToyContainer(onState) {
  const sdk = document.getElementById('toy-sdk');
  if (!sdk && !window.toy) return;

  function connect() {
    const toy = window.toy;
    if (!toy) return;
    const root = document.documentElement;
    let off, revision = 0, active = true;
    function apply(state) {
      if (!active || !state?.safeArea) return;
      ++revision; // A push supersedes any in-flight snapshot, even mid-rotation.
      for (const edge of ['top','right','bottom','left']) {
        const value = state.safeArea[edge]; // Already CSS pixels, unlike Android.
        const inset = Number.isFinite(value) ? Math.max(0,value) : 0;
        root.style.setProperty('--toy-' + edge,inset + 'px');
      }
      root.classList.toggle('toy-bars',state.safeArea.top > 0 || state.safeArea.bottom > 0);
      onState(toy,state);
    }
    async function read() {
      const id = ++revision;
      let state;
      try { state = await toy.getContainerState() } catch { return } // Web preview
      if (!active || id !== revision) return;
      apply(state);
      if (!off) window.addEventListener('resize',read);
    }
    read();
    try { off = toy.onContainerChange(apply) } catch { /* Older clients and Web */ }
    window.addEventListener('pagehide',() => {
      active = false;
      window.removeEventListener('resize',read);
      off?.();
    },{once:true});
  }
  if (window.toy) connect();
  else sdk.addEventListener('load',connect,{once:true});
  window.addEventListener('pageshow',e => { if (e.persisted) connect() });
}

// Only the display and controls stay inside this rectangle. The neon rim still
// follows the glass. CSS safe areas and native WebView insets are combined by max.
function createLayout(config) {
  const root = document.documentElement;
  const stage = document.getElementById('stage');
  const surface = document.getElementById('surface');
  const header = surface.querySelector('.top');
  const dock = surface.querySelector('.dock');
  const calendar = document.getElementById('calendar');
  const lunar = document.getElementById('lunarLine'), solar = document.getElementById('solarLine');
  const countdown = document.getElementById('countdown');
  const clock = surface.querySelector('.clock');
  const visual = surface.querySelector('.visual');
  const mark = surface.querySelector('.watermark');
  const px = value => value.toFixed(2) + 'px';
  const clamp = (min, value, max) => Math.min(max,Math.max(min,value));
  window.onLumaInsets = (...values) => {
    ['top','right','bottom','left','corner'].forEach((edge,i) => {
      root.style.setProperty('--native-' + edge,px((values[i] || 0) / window.devicePixelRatio));
    });
    fit();
  };
  let lastBounds;
  function fit() {
    const w = surface.clientWidth, h = surface.clientHeight;
    if (!w || !h) return;
    const viewport = stage.getBoundingClientRect();
    const bounds = surface.getBoundingClientRect();
    const signature = [bounds.x,bounds.y,w,h,viewport.width,viewport.height].join(',');
    if (lastBounds && signature !== lastBounds) {
      for (const element of [clock,visual]) element?.getAnimations?.().forEach(anim => anim.cancel());
    }
    lastBounds = signature;
    const hidden = stage.classList.contains('immersive');
    const toyBars = root.classList.contains('toy-bars');
    // In a very short Toy window, put both control groups in the top row
    // instead of squeezing the clock between two separate toolbars.
    const singleBar = toyBars && h < 236 && w >= 360;
    const stacked = config.direction === 'portrait' || (config.direction === 'auto' && w < h * .9);
    stage.classList.toggle('stacked',stacked);
    // Breakpoints refer to usable content, including split windows, not device names.
    surface.classList.toggle('single-bar',singleBar);
    surface.classList.toggle('compact',w < 685 || singleBar);
    surface.classList.toggle('narrow',w < 515);
    surface.classList.toggle('small',w < 375 || (singleBar && w < 515));
    surface.classList.toggle('tiny',w < 335);
    surface.classList.toggle('micro',w < 300 || (singleBar && w < 410));
    surface.classList.toggle('short',h < 495);
    surface.classList.toggle('low',h < 310);
    surface.classList.toggle('mark-below',w < 655 && config.withMark);

    // Measure the real control heights, even when the OS scales UI text.
    const margin = clamp(9,Math.min(w,h)*.038,52);
    const top = hidden ? margin : header.offsetTop + header.offsetHeight;
    // Anchor the time to the panel, not to the asymmetric safe area. Reserve
    // the larger inset on BOTH sides so there is no lateral shift on rotation.
    const centered = !stacked || viewport.width >= viewport.height;
    const cx = centered ? viewport.left + viewport.width/2 - bounds.left : w/2;
    const cy = viewport.top + viewport.height/2 - bounds.top;
    const limit = Math.max(1,2 * (Math.min(cx,w-cx) - margin));
    // Align the mode switch with the digits when the safe rectangle permits it.
    const halfDock = dock.offsetWidth/2;
    const dockX = centered && Math.min(cx,w-cx) >= halfDock+6 ? cx : w/2;
    dock.style.left = px(singleBar ? header.offsetLeft + halfDock : dockX);
    if (!singleBar && config.withMark && dockX + halfDock + 5 > mark.offsetLeft) surface.classList.add('mark-below');
    const bottom = hidden || singleBar ? Math.min(h-margin, config.withMark ? mark.offsetTop-5 : h) : dock.offsetTop;
    const room = Math.max(1,bottom-top);
    let dateSize = clamp(12,Math.min(w*.043,h*(stacked ? .035 : .038)),40);
    calendar.classList.remove('two-lines');
    calendar.style.fontSize = px(dateSize);
    if (calendar.offsetWidth > limit && !lunar.hidden && !solar.hidden) calendar.classList.add('two-lines');
    clock.style.left = px(cx);
    visual.style.left = px(cx);
    if (calendar.offsetWidth > limit) {
      dateSize *= limit/calendar.offsetWidth;
      calendar.style.fontSize = px(dateSize);
    }
    const dateHeight = calendar.offsetHeight;
    const gap = dateHeight ? clamp(3,room*(stacked ? .028 : .042),48) : 0;
    calendar.style.bottom = `calc(100% + ${px(gap)})`;
    // Reserve a separate lane below the digits. A long custom name truncates
    // before the countdown numbers. No measurements depend on animated glyphs.
    const countGap = countdown.hidden ? 0 : clamp(4,room*(stacked ? .022 : .031),32);
    if (!countdown.hidden) {
      countdown.style.fontSize = px(clamp(12,Math.min(w*.042,h*(stacked ? .035 : .041)),38));
      countdown.style.maxWidth = px(limit);
      countdown.style.top = 'calc(100% + '+px(countGap)+')';
    }
    const countHeight = countdown.hidden ? 0 : Math.ceil(countdown.offsetHeight)+countGap+1;
    const waves = !stage.classList.contains('no-waves');
    // SVG cells are 2:3. Account for separators, stacked row gaps and the
    // smaller seconds line without measuring in-flight transforms or glyphs.
    const cols = stacked ? 4/3 : config.withSeconds ? 4.6 : 4/1.5 + .3;
    const rows = !stacked ? 1 : config.withSeconds ? 2.052 + 1.36*.252 : 2.026;
    const width = Math.min(limit,w*(hidden ? .94 : .904));
    let center, digitsHeight;
    if (centered && !toyBars) {
      // The calendar and waveform have their own budgets above and below
      // the physical center. Neither may push the time away from the center.
      const pad = clamp(3,room*.025,20);
      const upper = cy - top - dateHeight - gap - pad;
      const lower = bottom - cy - countHeight;
      const waveSpace = waves ? Math.min(lower*(countHeight ? .25 : .405),room*.19) : pad;
      digitsHeight = Math.max(1,Math.min(rows*width/cols,2*upper,2*(lower-waveSpace)));
      center = cy;
    } else {
      // Toy may cover much more of one edge than the other. Center the stack
      // within the usable room instead of reserving matching bars on both sides.
      const available = room - (waves ? room*(countHeight ? .132 : .172) : 0) - dateHeight - gap - countHeight;
      digitsHeight = Math.max(1,Math.min(rows*width/cols,available*(hidden ? .96 : .912)));
      center = top + Math.max(0,available-digitsHeight)*(waves ? .43 : .5) + dateHeight + gap + digitsHeight/2;
    }
    clock.style.top = px(center);
    clock.style.fontSize = px(digitsHeight/rows);
    if (waves) {
      const start = center + digitsHeight/2 + countHeight;
      const space = Math.max(0,bottom-start);
      const middle = start + space*.5;
      visual.style.top = px(middle);
      visual.style.height = px(Math.min(space*1.02,room*(stacked ? .24 : .39)));
    }
  }
  const observer = new ResizeObserver(fit);
  for (const element of [surface,header,dock,mark]) observer.observe(element);
  window.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('resize',fit);
  document.fonts?.ready.then(fit);
  return fit;
}
