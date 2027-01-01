'use strict';

window.UIKey = UI.key;
const Cinema = (() => {
  const box = document.getElementById('cinema');
  const {el, button, toast} = UI;
  let frame, video, job, timer, timeout, hideTimer, seekTimer, target;
  let hud, message, clock, fill, length, controls, hint, skip, options;
  let mode, index, server, tried, played, saved, lastDraw, stallTime, resumeAt;
  const active = () => !box.hidden;
  const context = () => frame && frame.contentWindow;
  const media = () => context() && context().player;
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
  function unload() {
    clearInterval(timer);
    clearTimeout(timeout);
    clearTimeout(hideTimer);
    clearTimeout(seekTimer);
    target = null;
    const art = media();
    const old = frame;
    frame = null;
    video = null;
    if (art && typeof art.destroy === 'function') {
      try { art.destroy(); } catch (_) {}
    }
    if (old && old.mediaPath) fetch(old.mediaPath, {method:'DELETE'}).catch(() => {});
    if (old) old.remove();
  }
  function close() {
    persist();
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
    launch(localStorage.getItem('tv_server') === '2' ? '2' : '1', false);
  }
  function launch(source, retry) {
    if (!retry) job.denied = null;
    persist();
    unload();
    server = source;
    tried = retry;
    const position = Number(job.params.set_time);
    resumeAt = saved = Number.isFinite(position) && position > 0 ? position : 0;
    played = false;
    lastDraw = stallTime = 0;
    mode = '';
    hud.hidden = skip.hidden = true;
    showResume();
    const f = frame = document.createElement('iframe');
    f.title = job.title;
    f.tabIndex = -1;
    f.allow = 'autoplay; fullscreen';
    f.options = {...job.params, server};
    f.failed = text => { if (f === frame) fail(text); };
    f.denied = code => {
      if (f !== frame) return;
      job.denied = 'Video sunucusu erişimi reddetti (HTTP ' + code + ').';
      fail(job.denied);
    };
    f.src = '/tv/player.html';
    box.insertBefore(f, message);
    timer = setInterval(() => {
      if (frame !== f) return;
      const doc = f.contentDocument;
      if (!doc) return;
      const error = doc.getElementById('info_text');
      if (error && error.textContent.trim()) return fail(error.textContent.trim().slice(0, 160));
      const v = doc.querySelector('video');
      if (!v) return;
      clearInterval(timer);
      video = v;
      attach(v);
    }, 120);
    limit(f);
  }
  function limit(f) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (frame === f) fail(resumeAt ? 'Kayıtlı konuma gidilemedi.' : 'Video zamanında yüklenemedi.');
    }, 22000);
  }
  function showResume() {
    message.classList.toggle('resuming', !!resumeAt);
    message.textContent = resumeAt ? format(resumeAt) + ' konumundan devam ediliyor…' : 'Bölüm yükleniyor…';
    message.hidden = false;
  }
  function fail(text) {
    if (!tried && !played) return launch(server === '1' ? '2' : '1', true);
    persist();
    unload();
    message.classList.remove('resuming');
    skip.hidden = true;
    message.hidden = false;
    message.textContent = job.denied || text || 'Video açılamadı.';
    mode = 'error';
    menu([
      ['Tekrar Dene', () => launch(server, false)],
      ['Kaynağı Değiştir', changeSource],
      ['Geri', close, 'back']
    ]);
  }
  function attach(v) {
    let wasMuted = v.muted;
    if (resumeAt) v.muted = true;
    let started = false, running = false, nextAttempt = 0;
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
        v.muted = wasMuted;
        message.classList.remove('resuming');
      }
      clearTimeout(timeout);
      played = true;
      job.denied = null;
      stallTime = 0;
      message.hidden = true;
      if (!mode) reveal();
    }
    listen('playing', () => { started = running = true; playing(); });
    // The embed replaces the source for a new quality, language or stalled
    // link. webOS drops its early seek, so return to the position here.
    listen('loadstart', () => {
      const at = v.currentTime;
      if (!played || resumeAt || !Number.isFinite(at) || at < 1) return;
      resumeAt = at;
      job.params.set_time = String(at);
      started = false;
      nextAttempt = stallTime = 0;
      wasMuted = v.muted;
      v.muted = true;
      if (!running) return;
      showResume();
      limit(frame);
    });
    listen('timeupdate', () => { if (started && resumeAt) playing(); });
    listen('seeked', () => { if (v.paused) persist(); });
    listen('pause', () => {
      running = false;
      if (v.paused && !v.ended) persist();
      if (!mode && !v.ended && !resumeAt) reveal();
    });
    listen('waiting', () => { stallTime = Date.now(); });
    listen('ended', () => {
      persist();
      if (job.next) job.next();
      else close();
    });
    if (v.readyState >= 3) ready();
    else v.addEventListener('canplay', ready, {once:true});
    timer = setInterval(() => {
      if (v !== video) return;
      if (v.error) return fail('Video oynatılamadı.');
      if (stallTime && !v.paused && Date.now() - stallTime > 16000) return fail('Video akışı durdu.');
      if (!resumeAt && stallTime && !v.paused && Date.now() - stallTime > 1200) {
        message.textContent = 'Yükleniyor…';
        message.hidden = false;
      }
      if (played && !v.paused && Date.now() - lastDraw > 30000) {
        if (lastDraw) persist();
        lastDraw = Date.now();
      }
      const intro = frame.contentDocument.querySelector('.skip-btn');
      skip.hidden = !!resumeAt || !intro || intro.style.display === 'none' || !hud.hidden;
      if (!hud.hidden) drawTime();
    }, 450);
  }
  function play() {
    const v = video;
    if (v) v.play().catch(() => {
      if (video === v && v.paused) { reveal(); toast('Başlatmak için OK tuşuna basın'); }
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
    if (frame) frame.contentDocument.documentElement.classList.add('with-hud');
    skip.hidden = true;
    clock.parentNode.hidden = !video;
    drawTime();
    if (mode || !video) return;
    controls.textContent = '';
    hint.textContent = (video.paused ? 'OK  Oynat' : 'OK  Duraklat') + '        ◀  ▶  10 sn sar        ▼  Seçenekler        Geri  Çık';
    hint.style.whiteSpace = 'pre';
    if (!video.paused) hideTimer = setTimeout(() => {
      hud.hidden = true;
      if (frame) frame.contentDocument.documentElement.classList.remove('with-hud');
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
    localStorage.setItem('tv_server', other);
    launch(other, false);
  }
  function skipOpening() {
    if (context() && typeof context().skipOpening === 'function') context().skipOpening();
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
    const art = media();
    const setting = art && art.setting.option.find(s => s.value === key);
    if (!setting || !setting.selector || !setting.onSelect) return toast('Seçenek bulunamadı.');
    const previous = index;
    const entries = [];
    let selected = 0;
    const subtitle = key === 'subtitle';
    function subtitles(show) {
      context()._.subtitle_closed = !show;
      localStorage.setItem('art_subtitle_show', String(show));
      art.subtitle.show = show;
    }
    if (subtitle) entries.push(['Kapalı', () => { subtitles(false); panel(previous); }]);
    for (const item of setting.selector) {
      if (item.onSwitch) continue;
      if (item.default && (!subtitle || !context()._.subtitle_closed)) selected = entries.length;
      entries.push([item.html.trim(), async () => {
        try {
          if (subtitle) subtitles(true);
          await setting.onSelect(item);
          if (media() === art) panel(previous);
        } catch (_) { toast('Seçenek uygulanamadı.'); }
      }]);
    }
    if (!entries.length) return toast('Seçenek bulunamadı.');
    mode = 'settings';
    menu(entries, selected, title + '   ·   OK ile seç');
  }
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
  window.addEventListener('message', e => {
    if (!frame || e.source !== context() || e.origin !== location.origin || !e.data || e.data.ID !== 'player') return;
    if (e.data.type === 'episode_change' && e.data.direct === 'next_episode' && job.next) job.next();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && video) { video.pause(); persist(); }
  });
  window.addEventListener('pagehide', persist);
  return {active, key, start};
})();
