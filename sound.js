// Only the player reaches the speakers. Microphone data ends at the analyser.
function createSound(config,save) {
  const $ = id => document.getElementById(id);
  const demo = $('demo'), local = $('local'), listen = $('listen');
  const player = new Audio();
  player.loop = true;
  player.preload = 'metadata';
  const transport = document.querySelector('.playback');
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  let context, analyser, spectrum, stream, microphone, source, blobURL;
  let pending = false, attempt = 0;
  const gains = [0, 0, 0], baseline = [.45, .22, .08];
  const indicators = [...document.querySelectorAll('#musicButton .levels i')];
  const native = window.LumaAndroid;
  const phone = $('phoneAudio'), meter = $('phoneMeter');
  const supported = typeof native?.followMusic === 'function';
  // Only opt-in playback of our own tracks gets a system MediaSession. The
  // phone-output meter is passive and must never take another player's place.
  const system = typeof native?.music === 'function';
  const demoBands = atob(/*demoBands*/'');
  let track, trackToken = -1, lastBand = 0, trackBands = [0,0,0];
  const isPlaying = () => track ? track.state === 'playing' : !player.paused;
  const musicCommand = (cmd,ms=0,title='') => native.music(cmd,Math.round(ms),title,trackToken);
  if (system) {
    $('systemControls').hidden = false;
    if (!native.isXiaomi?.()) $('systemName').textContent = '系统媒体 · 后台播放';
  }
  let serial = 0, phoneToken = 0, phoneState = 'off';
  let phoneLevels = [0,0,0], lastSpectrum = 0;
  const descriptions = {
    off:'跟随其他应用播放的音乐', starting:'正在连接手机音频…',
    waiting:'已开启，等待手机播放音乐', playing:'正在跟随手机音乐',
    quiet:'检测到播放，暂未收到频谱'
  };
  if (supported) {
    phone.hidden = false;
    $('musicLead').textContent = '开启“手机音乐”需系统录音权限。只在本机分析播放频谱，不用麦克风收音。';
  }

  function initialize() {
    if (!context) {
      context = new AudioEngine();
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.minDecibels = -85;
      analyser.maxDecibels = -16;
      analyser.smoothingTimeConstant = .58;
      spectrum = new Uint8Array(analyser.frequencyBinCount);
      const media = context.createMediaElementSource(player);
      media.connect(context.destination);
      media.connect(analyser);
    }
    return context.resume();
  }
  function status(text = '') {
    $('soundStatus').textContent = text;
    $('soundStatus').hidden = !text;
  }
  function setIcon(button, id) {
    button.querySelector('use').setAttribute('href','#'+id);
  }
  function sync() {
    const playing = isPlaying();
    const following = phoneState === 'playing';
    const active = playing || !!stream || following;
    phone.classList.toggle('on',!!phoneToken);
    phone.setAttribute('aria-pressed',String(!!phoneToken));
    $('phoneInfo').textContent = descriptions[phoneState];
    $('phoneIcon').toggleAttribute('hidden',following);
    meter.hidden = !following;
    $('musicButton').classList.toggle('on', active);
    $('musicButton').setAttribute('aria-label', phoneToken ? '音乐律动，'+descriptions[phoneState] : stream ? '音乐律动，麦克风开启中' : playing ? '音乐律动，正在播放' : '音乐律动');
    if (!active) indicators.forEach(i => i.style.removeProperty('height'));
    demo.classList.toggle('on', playing && source === 'demo');
    local.classList.toggle('on', playing && source === 'file');
    listen.classList.toggle('on', !!stream);
    listen.setAttribute('aria-pressed',String(!!stream));
    $('micInfo').textContent = stream ? '正在感应环境声音，轻点关闭' : pending ? '正在请求麦克风权限…' : '感应周围的声音，仅在本机分析';
    setIcon(demo.querySelector('.action'), playing && source === 'demo' ? 'pause' : 'play');
    demo.setAttribute('aria-label', (playing && source === 'demo' ? '暂停' : '播放')+'蓝调时刻');
    if (system) {
      const testing = source === 'demo' && !!track;
      const trial = $('miTest');
      trial.disabled = testing && track.state === 'loading';
      trial.setAttribute('aria-label',(testing && playing ? '暂停' : '试播')+'蓝调时刻');
      setIcon(trial.querySelector('.trial-action'),testing && playing ? 'pause' : 'play');
      $('miPlayback').textContent = !testing ? '轻点试播，再返回桌面查看音乐岛' :
        trial.disabled ? '正在启动系统播放…' : playing ? '播放中，返回桌面查看系统音乐岛' : '已暂停，轻点继续试播';
    }
    transport.hidden = !source || !!stream || pending || !!phoneToken;
    setIcon($('playPause'), playing ? 'pause' : 'play');
    $('playPause').setAttribute('aria-label',playing ? '暂停' : '继续播放');
    $('playPause').disabled = track?.state === 'loading';
    $('trackPermission').hidden = !track || source !== 'file' || track.allowed;
  }
  function endTrack() {
    if (track) musicCommand('stop');
    track = null; trackToken = 0; lastBand = 0;
  }
  function startTrack(kind,ms) {
    player.pause();
    if (context?.state === 'running') context.suspend().catch(()=>{});
    trackToken = ++serial;
    track = {state:'loading',ms,length:0,allowed:true};
    lastBand = 0;
    musicCommand(kind,ms,kind === 'demo' ? '蓝调时刻' : $('filename').textContent);
    sync(); seekDisplay();
  }
  function systemChanged() {
    if (!system || phoneToken || stream || pending) return;
    status();
    if (config.systemMusic) {
      if (!player.paused) startTrack(source,player.currentTime*1000);
    } else if (track) {
      const {ms,state} = track;
      endTrack();
      if (player.src) {
        player.currentTime = ms/1000;
        if (state === 'playing') play(source);
      } else {
        source = null;
        status('系统播放已关闭，请重新选择音乐。');
      }
      sync(); seekDisplay();
    }
  }
  window.onLumaTrack = (token,state,kind,title,ms,length,allowed) => {
    if (!system || !config.systemMusic || config.style !== 'glow' || phoneToken || stream || pending) return;
    if (trackToken === 0 || (trackToken > 0 && token !== trackToken)) return;
    if (state === 'idle' || state === 'error') {
      const wasDemo = source === 'demo';
      trackToken = 0;
      track = source = null;
      sync();
      if (state === 'error') {
        status('系统播放失败，请检查文件，或关闭“系统音乐岛”后重试。');
        if (wasDemo) $('miPlayback').textContent = '系统播放失败，轻点重试';
      }
      return;
    }
    trackToken = token; serial = Math.max(serial,token);
    const changed = !track || state !== track.state || track.allowed !== allowed || kind !== source ||
      (kind === 'file' && $('filename').textContent !== title);
    source = kind;
    track = {ms,length,state,allowed,stamp:performance.now()};
    if (changed) {
      if (source === 'file') $('filename').textContent = title;
      sync();
    }
    seekDisplay();
  };
  window.onLumaTrackBands = (token,state,bass,mid,high) => {
    if (token !== trackToken || !track || source !== 'file') return;
    if (state === 'playing') {
      if (performance.now()-lastBand > 500) status();
      lastBand = performance.now(); trackBands = [bass/1000,mid/1000,high/1000];
    } else if (state === 'denied') status('未获得录音权限，仍可正常播放。');
    else if (state === 'unsupported' || state === 'quiet') status('系统未提供本地音乐频谱，可关闭“系统音乐岛”使用普通播放。');
  };
  $('trackPermission').addEventListener('click',()=>{ if (track) { status(); musicCommand('meter') } });
  function stopMic() {
    attempt++;
    pending = false;
    microphone?.disconnect();
    stream?.getTracks().forEach(track => track.stop());
    stream = microphone = null;
    sync();
  }
  // The native meter owns the Android effect. Tokens keep callbacks from a
  // previous source, including late permission replies, out of the current one.
  function rememberPhone(value) {
    if (config.followMusic === value) return;
    config.followMusic = value;
    save();
  }
  function stopPhone(forget = true) {
    if (!phoneToken) return;
    phoneToken = 0;
    phoneState = 'off';
    phoneLevels = [0,0,0];
    if (forget) rememberPhone(false);
    native.followMusic(0,false);
    status();
    sync();
  }
  function startPhone(ask) {
    if (!supported || phoneToken) return;
    stopMic();
    if (track) { endTrack(); source = null }
    player.pause();
    if (context?.state === 'running') context.suspend().catch(()=>{});
    status();
    phoneState = 'starting';
    phoneToken = ++serial;
    sync();
    native.followMusic(phoneToken,ask);
  }
  function setGlow(enabled) {
    if (!enabled) stopPhone(false);
    else if (config.followMusic) startPhone(false);
  }
  phone.addEventListener('click',()=>phoneToken ? stopPhone() : startPhone(true));
  window.onLumaPlayback = (token,state,bass,mids,highs) => {
    if (!phoneToken || token !== phoneToken) return;
    if (state === 'denied' || state === 'unsupported') {
      stopPhone();
      status(state==='denied' ? '未获得录音权限。可在系统设置中允许后重试。' :
        '当前设备无法提供播放频谱。可以改用本地音乐，或手动开启麦克风。');
      return;
    }
    if (state === 'playing') {
      lastSpectrum = performance.now();
      phoneLevels = [bass/1000,mids/1000,highs/1000];
    } else phoneLevels = [0,0,0];
    if (state === phoneState && config.followMusic) return;
    phoneState = state;
    rememberPhone(true);
    status(state === 'quiet' ? '如果一直没有律动，请检查媒体音量，或换个播放器。部分设备或音源不提供频谱。' : '');
    sync();
  };

  async function useMic() {
    status();
    if (stream || pending) return stopMic();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      status('麦克风需要支持此功能的浏览器和 HTTPS 或 localhost 地址。当前仍可使用内置或本地音乐。');
      return;
    }
    stopPhone();
    if (track) { endTrack(); source = null }
    const ticket = ++attempt;
    pending = true;
    sync();
    try {
      await initialize();
      if (ticket !== attempt) return;
      const input = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression:false } });
      if (ticket !== attempt || document.hidden) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      pending = false;
      stream = input;
      player.pause();
      microphone = context.createMediaStreamSource(input);
      microphone.connect(analyser);
      input.getAudioTracks()[0].addEventListener('ended',stopMic,{once:true});
      sync();
    } catch (error) {
      if (ticket !== attempt) return;
      stopMic();
      status(error.name === 'NotAllowedError' ? '未获得麦克风权限。可在浏览器设置中允许访问后再试。' : '无法使用麦克风，请检查设备或改用本地音乐。');
    }
  }
  async function play(kind, file) {
    status();
    stopPhone();
    stopMic();
    if (track && kind === source && !file) {
      if (track.state !== 'loading') musicCommand(isPlaying() ? 'pause':'play');
      return;
    }
    if (!file && kind === source && !player.paused) return player.pause();
    const ticket = attempt;
    try {
      const next = kind !== source || !!file;
      if (next) {
        if (blobURL) URL.revokeObjectURL(blobURL);
        blobURL = file ? URL.createObjectURL(file) : null;
        source = kind;
        player.src = blobURL || './assets/blue-hour.mp3';
        $('filename').textContent = file?.name || '从设备选择音频文件';
        seekDisplay();
      }
      if (system && config.systemMusic) return startTrack(kind,next ? 0 : player.currentTime*1000);
      await Promise.all([initialize(),player.play()]);
    } catch (error) {
      if (ticket !== attempt || error.name === 'AbortError') return;
      player.pause();
      status(!AudioEngine ? '此浏览器不支持音频分析。' : '音频播放失败。请点播放重试，或选择 MP3、M4A 等可播放的文件。');
    } finally { sync() }
  }
  function seekDisplay() {
    const length = track ? track.length/1000 : player.duration;
    const available = Number.isFinite(length) && length > 0;
    const current = available ? (track ? track.ms/1000 : player.currentTime) : 0;
    $('position').disabled = !available;
    $('position').max = available ? length : 1;
    $('position').value = current;
    $('position').style.setProperty('--progress',(available ? current/length*100 : 0)+'%');
    $('duration').textContent = `${Math.floor(current/60)}:${String(Math.floor(current%60)).padStart(2,'0')}`;
  }
  $('position').addEventListener('input', e => {
    if (track) {
      track.ms = Number(e.target.value)*1000;
      track.stamp = performance.now();
      musicCommand('seek',track.ms);
    } else if (Number.isFinite(player.duration)) player.currentTime = Number(e.target.value);
    seekDisplay();
  });
  player.addEventListener('timeupdate',seekDisplay);
  player.addEventListener('loadedmetadata',seekDisplay);
  player.addEventListener('play',sync);
  player.addEventListener('pause',sync);
  demo.addEventListener('click',() => play('demo'));
  $('miTest').addEventListener('click',()=>{
    if (system && config.systemMusic && config.style === 'glow') play('demo');
  });
  local.addEventListener('click',() => $('file').click());
  $('file').addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) play('file',file);
    e.target.value = '';
  });
  $('playPause').addEventListener('click',() => play(source));
  listen.addEventListener('click',useMic);
  $('musicSheet').addEventListener('close',() => { if (pending) stopMic() });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (stream || pending)) stopMic() });
  window.addEventListener('pagehide',stopMic);
  function pause(background=false) {
    if (track && !background) { endTrack(); source = null }
    stopMic();
    player.pause();
    if (context?.state === 'running') context.suspend().catch(()=>{});
  }
  window.addEventListener('luma-background',() => {
    // Android releases the meter on stop, then resumes our selection on return.
    if (phoneToken) {
      phoneState = 'waiting';
      phoneLevels = [0,0,0];
      status();
    }
    pause(true);
  });
  sync();

  // Average within frequency bands in Hz so different sample rates behave similarly.
  function energy(from, to) {
    const bin = context.sampleRate / analyser.fftSize;
    const first = Math.max(1,Math.round(from/bin));
    const last = Math.min(spectrum.length,Math.round(to/bin));
    let sum = 0;
    for (let i = first; i < last; i++) sum += spectrum[i] ** 2;
    return Math.sqrt(sum/(last-first))/255;
  }
  function sample() {
    const following = phoneState === 'playing';
    const active = isPlaying() || stream || following;
    let levels = [0,0,0];
    if (phoneToken) {
      if (following && performance.now()-lastSpectrum < 160) levels = phoneLevels;
    } else if (track && active) {
      if (source === 'demo' && demoBands.length) {
        // A 32 Hz envelope derived from the bundled MP3, synced to native seeks.
        const ms = track.ms + performance.now()-track.stamp;
        const offset = Math.floor(ms*.032)*3 % demoBands.length;
        levels = [0,1,2].map(i=>demoBands.charCodeAt(offset+i)/255);
      } else if (performance.now()-lastBand < 180) levels = trackBands;
    } else if (active) {
      analyser.getByteFrequencyData(spectrum);
      levels = [energy(35,170),energy(170,1400),energy(1600,8400)];
    }
    for (let i=0;i<3;i++) {
      // Track the local noise floor so a kick still stands out in a loud song.
      baseline[i] += (levels[i] - baseline[i]) * .028;
      const transient = Math.max(0,levels[i]-baseline[i]);
      const target = Math.min(1, levels[i]*[.55,1.08,1.48][i] + transient*[3.2,4.5,5.8][i]);
      gains[i] += (target - gains[i]) * (target > gains[i] ? .74 : .24);
    }
    if (active) {
      indicators.forEach((el,i) => {
        const height = (24 + gains[[2,0,1,0,2][i]] * [56,65,85,58,70][i])+'%';
        el.style.height = height;
        if (following && $('musicSheet').open) meter.children[i].style.height = height;
      });
    }
    return gains;
  }
  return {sample,pause,setGlow,systemChanged};
}
