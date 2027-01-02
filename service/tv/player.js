'use strict';

const Cinema = (() => {
  const box = document.getElementById('cinema');
  const {el, button, toast} = UI;
  const storage = localStorage;
  let video, job, pending, timer, timeout, hideTimer, seekTimer, target;
  let source, group, item, subtitle, cues, captions, shown;
  let hud, message, clock, fill, length, controls, hint, skip, options;
  let mode, index, server, tried, played, saved, lastDraw, stallTime, resumeAt, steadyAt, recoveries, checking;
  const active = () => !box.hidden;
  function format(seconds) {
    const n = Math.floor(seconds || 0);
    return (n >= 3600 ? Math.floor(n / 3600) + ':' : '') +
      String(Math.floor(n / 60) % 60).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  }
  function persist() {
    if (!video || !played || resumeAt || video.seeking || target != null) return;
    const seconds = video.currentTime;
    if (!Number.isFinite(seconds) || seconds < 1 || Math.abs(seconds - saved) < 1) return;
    saved = seconds;
    job.params.set_time = String(saved);
    job.save(saved, video.duration);
  }
  // webOS decodes one video at a time. Release it before opening another.
  function release() {
    clearInterval(timer);
    clearTimeout(timeout);
    clearTimeout(hideTimer);
    clearTimeout(seekTimer);
    target = null;
    const old = video;
    video = null;
    if (!old) return;
    old.pause();
    old.removeAttribute('src');
    old.load();
    old.remove();
  }
  function unload() {
    release();
    pending = source = group = item = subtitle = null;
    cues = [];
    drawCaptions();
  }
  function close() {
    persist();
    if (item) $.ajax({url:item.url, method:'DELETE'});
    unload();
    box.textContent = '';
    box.hidden = true;
    document.getElementById('screen').hidden = false;
    job.exit();
    job = null;
  }
  function start(config) {
    if (active()) { persist(); unload(); }
    job = config;
    box.hidden = false;
    document.getElementById('screen').hidden = true;
    Thumbnails.sync();
    box.textContent = '';
    captions = el('div', 'captions', box);
    message = el('p', 'message', box);
    skip = button(box, '▲  İntroyu Atla');
    skip.id = 'skip';
    skip.onclick = skipOpening;
    hud = el('div', 'hud', box);
    el('h2', '', hud, job.title);
    const time = el('div', 'time', hud);
    clock = el('span', '', time);
    const line = el('div', 'timeline', time);
    fill = el('i', '', line);
    length = el('span', '', time);
    line.onclick = e => {
      if (!video || !video.duration) return;
      const rect = line.getBoundingClientRect();
      seek((e.clientX - rect.left) / rect.width * video.duration);
    };
    controls = el('div', 'controls', hud);
    hint = el('p', 'hint', hud);
    box.onmousemove = () => { if (!mode && video && hud.hidden) reveal(); };
    box.onclick = e => { if (e.target === box && video) toggle(); };
    recoveries = 0;
    launch(storage.getItem('tv_server') === '2' ? '2' : '1', false);
  }
  function launch(next, retry, avoid) {
    if (!retry) job.denied = null;
    persist();
    unload();
    server = next;
    tried = retry;
    const position = Number(job.params.set_time);
    resumeAt = saved = Number.isFinite(position) && position > 0 ? position : 0;
    played = false;
    lastDraw = stallTime = 0;
    mode = '';
    hud.hidden = skip.hidden = true;
    showResume();
    limit();
    const task = pending = {};
    $.ajax({
      url:'/tv/source', method:'POST', contentType:'application/json', dataType:'json', timeout:30000,
      data:JSON.stringify({params:{...job.params, server}, avoid})
    }).then(reply => {
      if (pending !== task) return;
      if (reply.error) {
        if (reply.detail) Diagnostics.note('kaynak ' + server, reply.detail);
        return fail(reply.error);
      }
      source = reply;
      group = source.groups.find(g => g.group === storage.getItem('art_sound')) || source.groups[0];
      const track = source.subtitles.find(s => s.group === storage.getItem('art_subtitle')) || source.subtitles[0];
      if (track) loadCaptions(track);
      open();
    }, () => { if (pending === task) fail('Oynatıcı başlatılamadı.'); });
  }
  // Prefer the saved quality, then the best one up to 1080p.
  function pick() {
    const wanted = Number(storage.getItem('art_quality')) || 1080;
    const items = group.items.slice().sort((a, b) => b.quality - a.quality);
    return items.find(x => x.quality === wanted) || items.find(x => x.quality <= 1080) || items[items.length - 1];
  }
  function open() {
    item = pick();
    const v = video = document.createElement('video');
    v.preload = 'auto';
    v.src = item.url;
    box.insertBefore(v, captions);
    attach(v);
  }
  // A new quality or language starts a new stream at the same second.
  function swap() {
    const at = resumeAt || (video ? video.currentTime : 0);
    release();
    mode = '';
    hud.hidden = skip.hidden = true;
    resumeAt = at >= 1 ? at : 0;
    if (resumeAt) job.params.set_time = String(resumeAt);
    stallTime = 0;
    showResume();
    limit();
    open();
  }
  function limit() {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      const text = resumeAt ? 'Kayıtlı konuma gidilemedi.' : 'Video zamanında yüklenemedi.';
      if (video) inspect(video, () => fail(text));
      else fail(text);
    }, 25000);
  }
  function showResume() {
    message.classList.toggle('resuming', !!resumeAt);
    message.textContent = resumeAt ? format(resumeAt) + ' konumundan devam ediliyor…' : 'Bölüm yükleniyor…';
    message.hidden = false;
  }
  // Links can expire or a host can stall. Ask for fresh ones and continue.
  function recover(text) {
    if (!played || recoveries >= 2) return fail(text);
    recoveries++;
    persist();
    if (!resumeAt && video.currentTime >= 1) job.params.set_time = String(video.currentTime);
    launch(server, false, item.url);
  }
  // The native player doesn't say why a link failed. Ask the relay.
  function inspect(v, done) {
    if (checking === v) return;
    checking = v;
    const started = played;
    $.ajax({url:item.url, method:'HEAD', timeout:6000}).then(() => ({status:200}), xhr => ({
      status:xhr.status, reason:item.url[0] !== '/' ? 'röle dışı ' + item.url.split('/')[2]
        : xhr.getResponseHeader && xhr.getResponseHeader('X-Tv-Error')
    })).then(({status, reason}) => {
      if (video !== v) return;
      checking = null;
      // A slow video can start while its link is being checked.
      if (!v.error && played && !started) return;
      Diagnostics.note('bağlantı', 'HTTP ' + status + (reason ? ' ' + reason : ''));
      if (status === 401 || status === 403) job.denied = 'Video sunucusu erişimi reddetti (HTTP ' + status + ').';
      done();
    });
  }
  function describe() {
    if (!video) return '';
    const type = /\.(mp4|m3u8)$/.exec(item.url);
    return ' ' + [type ? type[1] : 'harici', item.quality + 'p', 'hata=' + (video.error ? video.error.code : 0),
      'hazır=' + video.readyState, 'ağ=' + video.networkState].join(' ');
  }
  function fail(text) {
    Diagnostics.note('oynatıcı ' + server, text + describe());
    if (!tried && !played) return launch(server === '1' ? '2' : '1', true);
    persist();
    unload();
    message.classList.remove('resuming');
    skip.hidden = true;
    message.hidden = false;
    message.textContent = job.denied || text || 'Video açılamadı.';
    mode = 'error';
    Diagnostics.show();
    menu([
      ['Tekrar Dene', () => launch(server, false)],
      ['Kaynağı Değiştir', changeSource],
      ['Geri', close, 'back']
    ]);
  }
  function attach(v) {
    if (resumeAt) v.muted = true;
    let started = false, nextAttempt = 0;
    function listen(name, fn) {
      v.addEventListener(name, () => { if (video === v) fn(); });
    }
    function ready() {
      if (video !== v) return;
      play();
      if (!resumeAt) {
        clearTimeout(timeout);
        message.hidden = true;
        reveal();
      }
    }
    function playing() {
      if (resumeAt) {
        if (v.seeking || v.paused || v.readyState < 2 || !Number.isFinite(v.duration) || v.duration <= 0) return;
        const at = Math.min(resumeAt, v.duration);
        // webOS can silently drop MP4 seeks during metadata, canplay and even
        // the first playing event. Wait for the native clock to advance.
        const current = v.currentTime;
        if (!Number.isFinite(current) || current <= 0) return;
        const gap = at - current;
        // Native MP4 first echoes the requested time, then decodes from an
        // earlier keyframe. Let that short lead-in run behind the overlay.
        if (nextAttempt && (gap === 0 || (gap > .35 && gap <= 10))) return;
        if (gap > .35 || gap < -2) {
          if (Date.now() >= nextAttempt) {
            nextAttempt = Date.now() + 1200;
            v.currentTime = at;
          }
          return;
        }
        resumeAt = 0;
        v.muted = false;
        message.classList.remove('resuming');
      }
      clearTimeout(timeout);
      if (!played) {
        steadyAt = v.currentTime;
        Diagnostics.clear();
      }
      played = true;
      job.denied = null;
      stallTime = 0;
      message.hidden = true;
      if (!mode) reveal();
    }
    listen('playing', () => { started = true; playing(); });
    listen('timeupdate', () => { if (started && resumeAt) playing(); });
    listen('seeked', () => { if (v.paused) persist(); });
    listen('pause', () => {
      if (v.paused && !v.ended) persist();
      if (!mode && !v.ended && !resumeAt) reveal();
    });
    // webOS 2 also reports this when loading begins, where limit() applies.
    listen('waiting', () => { if (played) stallTime = Date.now(); });
    listen('ended', () => {
      persist();
      if (job.next) job.next();
      else close();
    });
    if (v.readyState >= 3) ready();
    else v.addEventListener('canplay', ready, {once:true});
    timer = setInterval(() => {
      if (v !== video) return;
      if (v.error) return inspect(v, () => recover('Video oynatılamadı.'));
      if (stallTime && !v.paused && Date.now() - stallTime > 16000) return recover('Video akışı durdu.');
      if (recoveries && played && v.currentTime - steadyAt > 30) recoveries = 0;
      if (!resumeAt && stallTime && !v.paused && Date.now() - stallTime > 1200) {
        message.textContent = 'Yükleniyor…';
        message.hidden = false;
      }
      if (played && !v.paused && Date.now() - lastDraw > 30000) {
        if (lastDraw) persist();
        lastDraw = Date.now();
      }
      const intro = source.opening;
      skip.hidden = !!resumeAt || !intro || !played || v.currentTime < intro.start || v.currentTime >= intro.end - 1 || !hud.hidden;
      if (!hud.hidden) drawTime();
    }, 450);
    // Start the native pipeline now. Older releases load nothing until play().
    play();
  }
  function play() {
    const v = video;
    const started = v && v.play();
    // Before webOS 4 play() returns nothing.
    if (started && started.catch) started.catch(() => {
      if (video === v && v.paused && played && !v.error) { reveal(); toast('Başlatmak için OK tuşuna basın'); }
    });
  }
  function toggle() {
    if (!video) return;
    if (video.paused) play();
    else video.pause();
    reveal();
  }
  function seek(seconds) {
    if (!video || !Number.isFinite(video.duration)) return;
    target = Math.max(0, Math.min(video.duration - .25, seconds));
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      video.currentTime = target;
      target = null;
      stallTime = 0;
    }, 180);
    reveal();
  }
  function drawTime() {
    if (!video) return;
    const t = target == null ? video.currentTime : target;
    clock.textContent = format(t);
    length.textContent = format(video.duration);
    fill.style.width = (video.duration ? t * 100 / video.duration : 0) + '%';
  }
  function reveal() {
    clearTimeout(hideTimer);
    hud.hidden = false;
    captions.classList.add('raised');
    skip.hidden = true;
    clock.parentNode.hidden = !video;
    drawTime();
    if (mode || !video) return;
    controls.textContent = '';
    hint.textContent = (video.paused ? 'OK  Oynat' : 'OK  Duraklat') + '        ◀  ▶  10 sn sar        ▼  Seçenekler        Geri  Çık';
    hint.style.whiteSpace = 'pre';
    if (!video.paused) hideTimer = setTimeout(() => {
      hud.hidden = true;
      captions.classList.remove('raised');
    }, 3200);
  }
  function menu(items, selected = 0, title = '') {
    options = items;
    index = Math.max(0, selected);
    reveal();
    controls.textContent = '';
    hint.textContent = title;
    items.forEach(([label, fn, icon], i) => {
      const b = button(controls, label, icon);
      b.onclick = fn;
      b.onmouseenter = () => mark(i);
    });
    mark(index);
  }
  function mark(i) {
    index = Math.min(options.length - 1, Math.max(i, 0));
    Array.from(controls.children).forEach((b, j) => b.classList.toggle('focus', j === index));
    const item = controls.children[index];
    if (item.offsetLeft + item.offsetWidth > controls.scrollLeft + controls.clientWidth) controls.scrollLeft = item.offsetLeft + item.offsetWidth - controls.clientWidth;
    if (item.offsetLeft < controls.scrollLeft) controls.scrollLeft = item.offsetLeft;
  }
  function changeSource() {
    const other = server === '1' ? '2' : '1';
    storage.setItem('tv_server', other);
    launch(other, false);
  }
  function skipOpening() {
    if (source && source.opening) seek(source.opening.end);
    skip.hidden = true;
  }
  function panel(selected = 0) {
    mode = 'panel';
    const entries = [[video.paused ? 'Oynat' : 'Duraklat', () => { mode = ''; toggle(); }, video.paused ? 'play' : 'pause']];
    if (job.previous) entries.push(['Önceki Bölüm', job.previous]);
    if (job.next) entries.push(['Sonraki Bölüm', job.next]);
    for (const [value, label] of [['subtitle','Altyazı'],['sound','Ses'],['quality','Kalite']]) {
      entries.push([label, () => settings(value, label)]);
    }
    entries.push([server === '1' ? 'Kaynak: Alfa' : 'Kaynak: Anizium', changeSource], ['Çık', close, 'back']);
    menu(entries, selected, '◀  ▶  Seç       OK  Uygula       Geri  Videoya dön');
  }
  function settings(key, title) {
    const previous = index;
    const entries = [];
    let selected = 0;
    const add = (label, active, run) => {
      if (active) selected = entries.length;
      entries.push([label, run]);
    };
    if (key === 'subtitle') {
      const hidden = storage.getItem('art_subtitle_show') === 'false';
      add('Kapalı', hidden, () => { storage.setItem('art_subtitle_show', 'false'); drawCaptions(); panel(previous); });
      source.subtitles.forEach(s => add(s.name, !hidden && s === subtitle, () => {
        storage.setItem('art_subtitle_show', 'true');
        storage.setItem('art_subtitle', s.group);
        if (s === subtitle && cues.length) drawCaptions();
        else loadCaptions(s);
        panel(previous);
      }));
    } else if (key === 'sound') {
      source.groups.forEach(g => add(g.name, g === group, () => {
        storage.setItem('art_sound', g.group);
        if (g === group) return panel(previous);
        group = g;
        swap();
      }));
    } else {
      group.items.slice().sort((a, b) => b.quality - a.quality).forEach(x => {
        add(x.quality + 'p' + ({1440:' (2K)', 2160:' (4K)'}[x.quality] || ''), x === item, () => {
          storage.setItem('art_quality', x.quality);
          if (x === item) return panel(previous);
          swap();
        });
      });
    }
    mode = 'settings';
    menu(entries, selected, title + '   ·   OK ile seç');
  }
  function stamp(text) {
    return String(text).replace(',', '.').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  }
  // Provider text may contain markup. Show it as plain text with line breaks.
  function plain(text) {
    return String(text).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').trim();
  }
  function loadCaptions(track) {
    subtitle = track;
    cues = [];
    drawCaptions();
    $.ajax({url:track.url, dataType:'json', timeout:20000}).then(data => {
      if (subtitle !== track || !Array.isArray(data)) return;
      cues = data.map(x => ({start:stamp(x.start), end:stamp(x.end), text:plain(x.text),
        italic:/^\s*<i>/i.test(x.text), top:x.position === 'margin_top'})).filter(x => x.text && x.end > x.start);
      drawCaptions();
    }, () => { if (subtitle === track) toast('Altyazı yüklenemedi.'); });
  }
  function drawCaptions() {
    if (!captions) return;
    const t = video && !resumeAt && storage.getItem('art_subtitle_show') !== 'false' ? video.currentTime : -1;
    const now = cues.filter(x => t >= x.start && t < x.end);
    if (shown && now.length === shown.length && now.every((x, i) => x === shown[i])) return;
    shown = now;
    captions.textContent = '';
    [true, false].forEach(top => {
      const lines = now.filter(x => x.top === top);
      if (!lines.length) return;
      const area = el('div', top ? 'top' : 'bottom', captions);
      lines.forEach(x => el('p', x.italic ? 'italic' : '', area, x.text));
    });
  }
  setInterval(() => { if (video) drawCaptions(); }, 100);
  function key(k, back, repeat) {
    if (back || k === 413) {
      if (k !== 413 && mode === 'settings') return panel();
      if (k !== 413 && mode === 'panel') { mode = ''; return reveal(); }
      return close();
    }
    if (mode && (k === 13 || k >= 37 && k <= 40)) {
      if (k === 13) return options[index][1]();
      if (k === 37 || k === 39) return mark(index + (k === 37 ? -1 : 1));
      if (mode !== 'error') { mode = ''; reveal(); }
      return;
    }
    if (!video) return;
    if (resumeAt) {
      if (video.paused && [13,32,179,415].includes(k)) play();
      return;
    }
    if (k === 38 && !skip.hidden) return skipOpening();
    if ([13,32,179].includes(k)) toggle();
    else if (k === 415) play();
    else if (k === 19) video.pause();
    else if (k === 38 || k === 40) panel();
    else if (k === 427 && job.next) job.next();
    else if (k === 428 && job.previous) job.previous();
    else if ([37,39,412,417].includes(k)) {
      const step = repeat || k === 412 || k === 417 ? 30 : 10;
      seek((target == null ? video.currentTime : target) + (k === 37 || k === 412 ? -step : step));
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && video) { video.pause(); persist(); }
  });
  window.addEventListener('pagehide', persist);
  return {active, key, start};
})();
