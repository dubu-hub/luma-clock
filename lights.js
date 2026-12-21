function createLights(sample) {
  const canvas = document.getElementById('wave');
  const ctx = canvas.getContext('2d');
  const trails = document.getElementById('trails');
  const rim = document.querySelector('.neon');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let w, h, gradient, colors, waveOn, neonOn, length, points;
  let phase = 0, distance = 0, last = 0, frame, dirty = true;
  const rays = [];
  const {sin, cos, PI, pow} = Math;
  const sparks = Array.from({length:100}, (_,i) => ({
    x: (i * .6180339887) % 1, y: sin(i*49.742), size: .35+.5*(1+sin(i*92)), delay: i*5.72
  }));

  // Several nested dashes form each travelling edge light, tapering away from the tip.
  for (let i=0; i<3; i++) {
    const ray = document.createElementNS(trails.namespaceURI, 'g');
    for (const [span, size, alpha] of [[.17,2,.21],[.088,2.4,.26],[.037,2.4,.48],[.012,2.5,.84]]) {
      const rect = document.createElementNS(trails.namespaceURI, 'rect');
      rect.setAttribute('x','1'); rect.setAttribute('y','1');
      rect.setAttribute('stroke','#f1ffff');
      rect.setAttribute('stroke-width',size);
      rect.setAttribute('opacity',alpha);
      rect.dataset.span = span;
      ray.append(rect);
    }
    rays.push(ray);
    trails.firstElementChild.append(ray);
  }
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (w && h) {
      const ratio = Math.min(window.devicePixelRatio || 1,2,2000/w);
      canvas.width = Math.ceil(w*ratio);
      canvas.height = Math.ceil(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      points = Math.min(350, Math.ceil(w/3));
      setGradient();
    }
    if (waveOn && colors) ribbon(phase,0,0,0);
    if (rim.clientWidth) {
      const r = parseFloat(getComputedStyle(rim).borderRadius)-1;
      const rw = rim.clientWidth-2, rh = rim.clientHeight-2;
      length = 2*(rw+rh) - (8-2*PI)*r;
      for (const ray of rays) for (const path of ray.children) {
        path.setAttribute('rx',r);
        path.setAttribute('width',rw); path.setAttribute('height',rh);
        const span = length * Number(path.dataset.span);
        path.setAttribute('stroke-dasharray',`${span} ${length-span}`);
      }
    }
    dirty = true;
  }
  function setGradient() {
    if (!colors || !w) return;
    gradient = ctx.createLinearGradient(0,0,w,0);
    const [a,b,c,d] = colors;
    for (const [x,color] of [[0,a+'00'],[.09,a+'50'],[.26,a],[.46,b],[.64,c],[.76,d],[.91,d+'65'],[1,d+'00']]) {
      gradient.addColorStop(x,color);
    }
    dirty = true;
  }
  function edges(beat, high) {
    if (!length) return;
    for (let i=0;i<rays.length;i++) {
      const end = ((distance + i/3 + .027) % 1) * length;
      for (const path of rays[i].children) path.setAttribute('stroke-dashoffset',length*Number(path.dataset.span)-end);
    }
    rim.querySelector('.bright').style.opacity = .59 + beat*.41;
    rim.querySelector('.soft').style.opacity = .66 + beat*.34;
    rim.querySelector('.soft').style.transform = `scale(${1-.005*beat})`;
    trails.style.opacity = .78 + high*.22;
  }
  function ribbon(t, bass, mid, high) {
    if (!w || !h) return;
    const center = h*.50;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle = gradient;
    ctx.fillStyle = gradient;
    const amplitude = Math.min(w*.105,h*.415);
    const waves = [];
    for (let i=0; i<=points; i++) {
      const x = i/points;
      const envelope = pow(sin(x*PI),1.72);
      const energy = bass*(1-x) + high*x + mid*envelope;
      const strength = amplitude*envelope*(.72 + .12*sin(6*x+t*.63) + .40*energy + .16*bass);
      const a = x*PI*5.5 - t + .86*sin(PI*x*2 + t*.42);
      const b = x*PI*6.35 + t*.72 + .47*cos(PI*x*3 - t*.43);
      const ripple = .09*cos(13*PI*x-t*1.6) + high*.13*sin(x*42+t*3);
      waves.push([x*w, strength*(.96*sin(a) + ripple), strength*(.72*sin(b+.7)+ripple),
        strength*(.87*cos(PI*x*4.5-t*.8+1.9)-ripple), strength*.39*sin(PI*x*7+t*.65), envelope]);
    }
    // Each ribbon is a fan of interpolated curves, edged with a finer luminous thread.
    function thread(from, to, u, width, opacity) {
      const ease = (1-cos(u*PI))/2;
      const twist = sin(u*PI)*.86;
      ctx.beginPath();
      for (let i=0; i<waves.length; i++) {
        const p = waves[i];
        const offset = p[from]*(1-ease) + p[to]*ease + twist*p[4];
        const y = center + offset / Math.sqrt(1 + .65*(offset/amplitude)**4);
        ctx.lineTo(p[0],y);
      }
      ctx.lineWidth = width;
      ctx.globalAlpha = opacity;
      ctx.stroke();
    }
    const line = Math.max(.72,Math.min(1.4,w/1170));
    for (const [i,j,count,opacity] of [[1,2,28,.27],[3,1,19,.15],[2,4,15,.1]]) {
      for (let k=0;k<count;k++) thread(i,j,k/count,.73*line,opacity);
    }
    for (let i=1;i<=3;i++) {
      const power = i===1 ? 1 : i===2 ? .72 : .5;
      for (const [width,alpha] of [[22,.026],[10,.052],[4,.13],[1.28,.84]]) {
        thread(i,1,0,width*line,alpha*power);
      }
    }
    for (const p of sparks) {
      const index = Math.floor(p.x*points);
      const node = waves[index];
      const intensity = (.5+.5*sin(t*1.85 + p.delay));
      const y = center + node[1]*.33 + node[5]*amplitude*p.y*(.69+.21*sin(p.delay+t*.6));
      ctx.globalAlpha = intensity*.75;
      ctx.beginPath();
      ctx.arc(node[0]+sin(p.delay+t)*9,y,line*p.size,0,2*PI);
      ctx.fill();
    }
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (!dirty && now - last < (reduce.matches ? 120 : 1000/32)) return;
    const delta = Math.min(.08,(now-last)/1000);
    last = now;
    const [bass,mid,high] = sample();
    if (reduce.matches && !dirty) return;
    if (!reduce.matches) {
      phase += delta*(.76 + bass*.94 + .48*mid);
      distance += delta*(.052 + bass*.094 + mid*.025 + high*.031);
    }
    if (waveOn) ribbon(phase,bass,mid,high);
    if (neonOn) edges(Math.max(bass,.48*mid,.25*high),high);
    dirty = false;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  observer.observe(rim);
  reduce.addEventListener('change',() => { dirty = true });
  let active = false;
  function updateLoop() {
    cancelAnimationFrame(frame);
    if (active && !document.hidden) frame = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange',updateLoop);
  return (palette,neon,waves,enabled) => {
    colors = palette;
    waveOn = waves;
    neonOn = neon;
    active = enabled;
    if (enabled) resize();
    updateLoop();
  };
}
