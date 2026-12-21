// Original tabular figures. Each has an 80 × 120 cell, including overshoot.
const figures = [
  'M40 5C63 5 75 22 75 52V68C75 98 63 115 40 115S5 98 5 68V52C5 22 17 5 40 5ZM40 18.5C26 18.5 20 30.5 20 52V68C20 89.5 26 101.5 40 101.5S60 89.5 60 68V52C60 30.5 54 18.5 40 18.5Z',
  'M16 27Q16 24.4 18 23L37 8Q39 6.5 42 6.5H50Q54 6.5 54 10.5V109.5Q54 113.5 50 113.5H43Q39 113.5 39 109.5V25L21.4 38.3Q16 42 16 36Z',
  'M6.2 33.5C7.6 17.3 21.3 5 40.6 5C60 5 73.4 16.6 73.4 34C73.4 47.4 66.7 57 53.7 70.1L24 99.7H71Q75 99.7 75 103.7V109.5Q75 113.5 71 113.5H9Q5 113.5 5 109.5V104Q5 100.6 7.7 97.8L44.8 60.1C54.5 50.1 58.2 43 58.2 35C58.2 25.1 51.2 18.3 40.1 18.3C29.4 18.3 22.4 24.5 21 34.3Q20.4 38 16.8 38H10Q5.8 38 6.2 33.5Z',
  'M6.8 31.2C9.6 14 23.9 5 40.6 5C60.4 5 73 16.5 73 33C73 45.1 65.6 54.1 54.6 57.1V57.6C68.1 60 76 69.6 76 83.7C76 102.2 61 115 40.1 115C20.5 115 6.6 104.6 4.1 88.2Q3.4 83.9 7.8 83.9H14.6Q18.1 83.9 19 87.5C21.6 96.5 29.5 101.6 40.3 101.6C52.9 101.6 60.5 94.2 60.5 83.2C60.5 71.3 52.6 65 38.7 65H31.5Q28 65 28 61.5V55.3Q28 51.8 31.5 51.8H38.4C50.7 51.8 58 44.7 58 34.5C58 25 51.3 18.2 40.3 18.2C30.1 18.2 23.2 24 21.4 32.3Q20.6 35.4 17 35.4H10.4Q6.2 35.4 6.8 31.2Z',
  'M3 82.9V76.3Q3 73.5 5 70.3L44.6 10.1Q47 6.5 51 6.5H60Q64 6.5 64 10.5V73.7H73.6Q77 73.7 77 77.2V83.4Q77 87 73.6 87H64V109.5Q64 113.5 60 113.5H53.5Q49.5 113.5 49.5 109.5V87H7Q3 87 3 82.9ZM18.4 73.7H49.5V26.1H49Z',
  'M9 58.5L12.3 10.6Q12.6 6.5 16.5 6.5H66.5Q70.5 6.5 70.5 10.5V16Q70.5 20 66.5 20H25.1L22.8 49.3C27.4 44.1 35.1 41 43.6 41C62.4 41 76 55.1 76 76.9C76 100 60.7 115 39.6 115C21.6 115 7.6 104.6 5 88.1Q4.3 84 8.5 84H15.6Q19.2 84 20 87.5C22.4 96.1 29.8 101.4 39.7 101.4C52.3 101.4 60.8 92 60.8 77.5C60.8 63.4 52.2 54.1 39.9 54.1C32.1 54.1 26.4 57.2 22.8 61.4Q21.2 63.2 18.2 63.2H13Q8.7 63.2 9 58.5Z',
  'M73 30.3Q74 34.6 69.4 34.6H62.6Q58.9 34.6 57.9 31C55.3 22.7 49.5 18.4 40.9 18.4C26.7 18.4 19.2 32.5 19.1 57H19.7C24.4 48.7 33.1 43.5 43.6 43.5C62.3 43.5 75.8 58 75.8 78.3C75.8 99.8 61 115 40.3 115C16.8 115 4.3 96.8 4.3 62.4C4.3 25 17.1 5 41.2 5C57.5 5 69.7 14.1 73 30.3ZM40.5 56.5C28.6 56.5 20.4 65.7 20.4 78.8C20.4 92.1 28.7 101.7 40.5 101.7C52.3 101.7 60.7 92.1 60.7 78.8C60.7 65.4 52.3 56.5 40.5 56.5Z',
  'M5 10.5Q5 6.5 9 6.5H71Q75 6.5 75 10.5V16.5Q75 19 73.8 21.8L33.3 109.8Q31.6 113.5 28.2 113.5H19.4Q14.9 113.5 17 109L58.5 20.5H9Q5 20.5 5 16.5Z',
  'M40 5C59.3 5 73 16.4 73 33.3C73 44.1 66.6 53.4 56.3 57.2V57.6C69 61.5 76.1 71.1 76.1 84C76.1 102.8 61.7 115 40 115S3.9 102.8 3.9 84C3.9 71.1 11 61.5 23.7 57.6V57.2C13.4 53.4 7 44.1 7 33.3C7 16.4 20.7 5 40 5ZM40 17.7C29.2 17.7 21.9 24.7 21.9 34.5C21.9 44.7 29.2 51.5 40 51.5S58.1 44.7 58.1 34.5C58.1 24.7 50.8 17.7 40 17.7ZM40 64.1C27.4 64.1 19 71.6 19 83C19 94.8 27.2 102 40 102S61 94.8 61 83C61 71.6 52.6 64.1 40 64.1Z',
  'M7 89.7Q6 85.4 10.6 85.4H17.4Q21.1 85.4 22.1 89C24.7 97.3 30.5 101.6 39.1 101.6C53.3 101.6 60.8 87.5 60.9 63H60.3C55.6 71.3 46.9 76.5 36.4 76.5C17.7 76.5 4.2 62 4.2 41.7C4.2 20.2 19 5 39.7 5C63.2 5 75.7 23.2 75.7 57.6C75.7 95 62.9 115 38.8 115C22.5 115 10.3 105.9 7 89.7ZM39.5 63.5C51.4 63.5 59.6 54.3 59.6 41.2C59.6 27.9 51.3 18.3 39.5 18.3C27.7 18.3 19.3 27.9 19.3 41.2C19.3 54.6 27.7 63.5 39.5 63.5Z'
];

function createClock() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const defs = document.querySelector('.symbols defs');
  const slots = [];
  for (const [i, pair] of document.querySelectorAll('.pair').entries()) {
    const ink = ['a','b','c'][i];
    defs.insertAdjacentHTML('beforeend', `<linearGradient id="ink-${i}" x1="0" x2="0.16" y1="0" y2="1">
      <stop stop-color="#fff"/><stop offset=".36" stop-color="#f3f8ff"/>
      <stop offset="1" stop-color="color-mix(in srgb, var(--${ink}) 27%, #ebf5ff)"/>
    </linearGradient>`);
    for (let j = 0; j < 2; j++) {
      const slot = document.createElement('span');
      slot.className = 'digit';
      slots.push(slot);
      pair.append(slot);
    }
  }
  function glyph(value, group) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 80 120');
    svg.setAttribute('class','glyph');
    svg.setAttribute('fill',`url(#ink-${group})`);
    svg.innerHTML = `<path fill-rule="evenodd" d="${figures[value]}"/>`;
    return svg;
  }

  // Each half carries an opaque sheet, with the same paper and ink alignment
  // as the single resting glyph. The outgoing page turns towards the viewer.
  function flip(slot, old, next, delay, play) {
    function half(node, lower) {
      const piece = document.createElement('span');
      piece.className = lower ? 'slice lower' : 'slice';
      piece.append(node.cloneNode(true));
      return piece;
    }
    const oldTop = half(old,false), oldBottom = half(old,true);
    const newTop = half(next,false), newBottom = half(next,true);
    slot.replaceChildren(newTop,oldTop,oldBottom,newBottom);
    // Keep the near edge inside its own cell even at the hinge.
    const turn = angle => 'perspective(11em) rotateX('+angle+'deg)';
    const fold = {duration:155,delay,fill:'both',easing:'linear'};
    // The exposed upper sheet brightens as the shadow of the old page recedes.
    play(newTop,[{filter:'brightness(.52)'},{filter:'brightness(1)'}],
      {...fold,duration:235,easing:'cubic-bezier(.3,.08,.28,1)'});
    play(oldTop,[
      {transform:turn(0),filter:'brightness(1)',opacity:1},
      {transform:turn(-72),filter:'brightness(.65)',opacity:1,offset:.85},
      {transform:turn(-90),filter:'brightness(.4)',opacity:0}
    ],{...fold,easing:'cubic-bezier(.44,.03,.79,.51)'});
    const hinge = play(oldBottom,[
      {opacity:1,filter:'brightness(1)'},
      {opacity:1,filter:'brightness(.76)',offset:.78},
      {opacity:0,filter:'brightness(.54)'}
    ],fold);
    // Both departing paths are transparent at the hinge. Retire them together
    // before the next paint even when finish events are delayed by a busy UI.
    const retire = () => { oldTop.remove(); oldBottom.remove() };
    if (hinge.finished) hinge.finished.then(retire,retire);
    else hinge.onfinish = retire;
    return play(newBottom,[
      {transform:turn(90),filter:'brightness(.45)',easing:'cubic-bezier(.25,.49,.47,.96)'},
      {transform:turn(0),filter:'brightness(1.05)',offset:.58,easing:'cubic-bezier(.22,.61,.37,1)'},
      {transform:turn(10),filter:'brightness(.96)',offset:.76,easing:'cubic-bezier(.43,0,.33,1)'},
      {transform:turn(0),filter:'brightness(1)'}
    ],{duration:282,delay:delay+fold.duration,fill:'both'});
  }
  function transition(slot, old, next, mode, delay, play) {
    if (mode === 'flip') return flip(slot, old, next, delay, play);
    slot.replaceChildren(old, next);
    const options = { delay, duration: 490, fill:'both', easing:'cubic-bezier(.22,.81,.2,1)' };
    if (mode === 'fade') {
      play(old,[{opacity:1}, {opacity:0,filter:'blur(.034em)',transform:'scale(1.06)'}], {...options,duration:320});
      return play(next,[{opacity:0,filter:'blur(.045em)',transform:'scale(.94)'}, {opacity:1,filter:'blur(0)',transform:'none'}], {...options,delay:delay+55});
    }
    if (mode === 'spring') {
      play(old,[{transform:'scale(1)'},{transform:'scale(.55)',opacity:0}], {...options,duration:175});
      return play(next,[{transform:'translateY(24%) scale(.54)',opacity:0},{transform:'translateY(0) scale(1)',opacity:1}],
        {...options,delay:delay+75,duration:545,easing:'cubic-bezier(.2,1.58,.36,1)'});
    }
    play(old,[{transform:'translateY(0)'},{transform:'translateY(-100%)'}],options);
    return play(next,[{transform:'translateY(100%)'},{transform:'translateY(0)'}],options);
  }
  const pending = new Map();
  function settle() { for (const finish of pending.values()) finish() }
  window.addEventListener('resize',settle);
  window.addEventListener('luma-background',settle);
  document.addEventListener('visibilitychange',settle);
  return (text, mode, preview = false) => {
    slots.forEach((slot, i) => {
      const value = text[i];
      const group = Math.floor(i / 2), old = slot.dataset.value;
      if (!mode || preview || value !== old) pending.get(slot)?.();
      if (!preview && value === old) return;
      slot.dataset.value = value;
      const next = glyph(value,group);
      if (!mode || reduced.matches || !slot.animate || old == null || !slot.offsetWidth) {
        slot.replaceChildren(next);
        return;
      }
      // Cancel the entire group on interruption. A missing finish event must
      // never leave a flap in place into the next second.
      const running = [];
      function play(node, frames, options) {
        const animation = node.animate(frames,options);
        running.push(animation);
        return animation;
      }
      const motion = transition(slot,glyph(old,group),next,mode,preview ? i * 23 : 0,play);
      const timeout = setTimeout(finish,motion.effect.getComputedTiming().endTime + 75);
      function finish() {
        if (pending.get(slot) !== finish) return;
        pending.delete(slot);
        clearTimeout(timeout);
        for (const anim of running) {
          anim.onfinish = anim.oncancel = null;
          anim.cancel();
        }
        slot.replaceChildren(next);
      }
      pending.set(slot,finish);
      motion.onfinish = motion.oncancel = finish;
    });
  };
}
