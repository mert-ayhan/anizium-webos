'use strict';

// Focus is a pair of indices, never a geometry search through the DOM.
const UI = (() => {
  const screen = document.getElementById('screen');
  const notice = document.getElementById('notice');
  const busy = document.getElementById('busy');
  const icons = {
    search: '<circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/>',
    list: '<path d="M5 3H19V22L12 17L5 22Z"/>',
    profile: '<circle cx="12" cy="7" r="5"/><path d="M2 22V20Q2 14 12 14T22 20V22"/>',
    play: '<path fill="currentColor" d="M5 3L21 12L5 21Z"/>',
    pause: '<path stroke-width="5" d="M7 3V21M17 3V21"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 10V18M12 6V8"/>',
    back: '<path d="M11 3L2 12L11 21M2 12H22"/>',
    check: '<path d="M2 13L9 20L22 4"/>',
    plus: '<path d="M2 12H22M12 2V22"/>'
  };
  const stack = [];
  let page, scroller, focused, editing, toastTimer, pending, lastBack = 0;
  function el(tag, cls, parent, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }
  // A background crops to fill on every release. object-fit needs webOS 3.
  function backdrop(node, image, width = 1280) {
    Thumbnails.background(node, image && encodeURI(decodeURI(image)).replace(/"/g, '%22'), width);
  }
  function button(parent, text, icon) {
    const b = el('button', '', parent);
    b.tabIndex = -1;
    if (icons[icon]) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[icon] + '</svg>';
    el('span', '', b, text);
    return b;
  }
  function toast(text) {
    notice.hidden = false;
    notice.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.hidden = true; }, 2800);
  }
  function cancel() {
    pending = null;
    busy.hidden = true;
  }
  async function load(work, done, label = 'Yükleniyor…') {
    const task = pending = {};
    busy.textContent = label;
    busy.hidden = false;
    function fail(e, text) {
      if (!e.userMessage) Diagnostics.note('ekran', e);
      Diagnostics.show();
      const message = e.userMessage || text;
      if (page) toast(message);
      else show({title: message, rows: [actions([action('Tekrar Dene', () => load(work, done, label))])], r: 0});
    }
    let value;
    try {
      value = await work();
    } catch (e) {
      if (pending !== task) return;
      cancel();
      return fail(e, 'Bağlantı kurulamadı. Tekrar deneyin.');
    }
    if (pending !== task) return;
    cancel();
    // The work is over here, so an error while drawing is never a cancelled task.
    try {
      done(value);
      Diagnostics.clear();
    } catch (e) { fail(e, 'Ekran açılamadı. Tekrar deneyin.'); }
  }
  function action(label, run, icon) { return {label, run, icon}; }
  function actions(items, type = 'actions', c = 0) { return {type, items, c}; }
  function rail(label, items, run, c = 0) { return {type: 'rail', label, items, run, c}; }
  function field(label, type, submit, value = '') {
    return {type: 'field', items: [{label, type, submit, value}], c: 0};
  }
  function show(next, mode = 'push') {
    cancel();
    stopEdit();
    if (page) page.rows.forEach(row => { row.node = row.track = null; });
    if (mode === 'root') stack.length = 0;
    else if (mode === 'section') stack.splice(1);
    else if (page && mode === 'push') stack.push(page);
    page = next;
    draw();
  }
  function draw() {
    stopEdit();
    focused = null;
    screen.textContent = '';
    screen.className = page.kind || '';
    scroller = el('div', 'scroll', screen);
    if (page.hero) {
      const hero = el('section', 'hero', scroller);
      const h = page.hero;
      if (h.image) backdrop(el('div', 'backdrop', hero), h.image);
      el('div', 'shade', hero);
      const name = el('h1', '', hero, h.name);
      if (h.name.length > 24) name.className = 'long';
      el('p', 'meta', hero, h.meta);
      if (h.summary) el('p', 'summary', hero, h.summary);
    }
    if (page.title) el('h1', 'title', scroller, page.title);
    page.rows.forEach((row, r) => {
      const nav = row.type === 'nav';
      row.node = el(nav ? 'nav' : 'section', row.type, nav ? screen : scroller);
      if (nav) {
        const logo = el('strong', 'brand', row.node);
        logo.innerHTML = '<svg viewBox="0 0 40 38"><path fill="#fa1934" stroke="none" d="M0 36L25 1L40 36L18 26L26 21L29 23L24 13L9 36Z"/></svg>ANIZIUM';
      }
      if (row.type === 'rail') {
        if (!row.label) row.node.classList.add('compact');
        el('h2', '', row.node, row.label);
        row.track = el('div', 'track', row.node);
        row.start = -1;
      } else if (row.type === 'field') {
        const item = row.items[0];
        const input = el('input', '', row.node);
        input.type = item.type;
        input.value = item.value;
        input.placeholder = item.label;
        input.autocomplete = 'off';
        input.setAttribute('aria-label', item.label);
        input.oninput = () => { item.value = input.value; };
        input.onfocus = () => { editing = input; move(r, 0); };
        input.onblur = () => { if (editing === input) editing = null; };
        wire(input, r, 0);
      } else {
        row.items.forEach((item, c) => {
          const b = button(row.node, item.label, item.icon);
          if (item.active) b.classList.add('active');
          if (item.image) {
            backdrop(el('i', 'avatar', b), item.image, 300);
          }
          wire(b, r, c);
        });
      }
    });
    if (page.empty) el('p', 'empty', scroller, page.empty);
    // Layout is fixed until a new page is drawn. Read offsets together once.
    const inset = screen.clientWidth * 0.085;
    const max = scroller.scrollHeight - scroller.clientHeight;
    page.rows.forEach(row => { row.top = Math.min(max, Math.max(0, row.node.offsetTop - inset)); });
    move(page.r || 0);
  }
  function wire(node, r, c) {
    node.onmousemove = () => { if (!editing && !pending) move(r, c, true); };
    node.onclick = e => {
      if (pending) return;
      if (e.currentTarget.tagName === 'INPUT') return move(r, c, true);
      // A press on a button leaves the field focused, so leave it here.
      stopEdit();
      move(r, c, true);
      activate();
    };
    node.onmousedown = e => { if (node.tagName !== 'INPUT') e.preventDefault(); };
  }
  function paint(row, r, pointer) {
    // A row only owns its five visible tiles. Keep shared tiles on a one-step scroll.
    const start = Math.max(0, Math.min(row.items.length - 5,
      pointer && row.start >= 0 ? row.start : Math.max(row.c - 4, Math.min(row.start, row.c))));
    if (start === row.start) return;
    const track = row.track;
    const old = Array.from(track.children);
    const first = row.start;
    row.start = start;
    row.items.slice(start, start + 5).forEach((item, offset) => {
      const c = start + offset;
      const existing = old[c - first];
      if (existing) { track.appendChild(existing); return; }
      const b = el('button', 'tile', track);
      b.tabIndex = -1;
      const art = el('div', 'art', b);
      if (item.image) Thumbnails.add(art, item);
      el('strong', '', b, item.label);
      el('small', '', b, item.meta);
      if (item.progress > 0) el('i', '', art).style.width = Math.min(100, item.progress) + '%';
      wire(b, r, c);
    });
    old.forEach((b, i) => { if (i + first < start || i + first >= start + 5) b.remove(); });
  }
  function move(r, c, pointer = false) {
    const row = page.rows[r];
    if (!row) return;
    if (c == null) {
      const from = page.rows[page.r];
      c = from && row.type === 'rail' && !row.label && from.type === 'rail'
        ? Math.min(from.c, row.items.length - 1) : row.c;
    }
    if (!row.items[c]) return;
    const vertical = page.r !== r || !focused;
    if (focused && !vertical && row.c === c) return;
    if (focused) focused.classList.remove('focus');
    page.r = r;
    row.c = c;
    if (vertical) {
      const first = page.rows.findIndex(x => x.type === 'rail');
      const center = Math.max(first, r);
      page.rows.forEach((line, i) => {
        if (line.type !== 'rail') return;
        if (i >= center - 1 && i <= center + (page.hero && r <= first ? 1 : 2)) paint(line, i, false);
        else if (line.start >= 0) { line.track.textContent = ''; line.start = -1; }
      });
      if (!pointer) {
        const top = row.type === 'nav' || (r <= first && page.hero) || (r <= 2 && page.kind === 'search') ? 0 :
          row.top;
        scroller.scrollTop = top;
        screen.classList.toggle('scrolled', top > 0);
      }
    }
    if (row.type === 'rail') {
      paint(row, r, pointer);
      focused = row.track.children[c - row.start];
    } else focused = row.node.children[c + (row.type === 'nav' ? 1 : 0)];
    focused.classList.add('focus');
    if (row.type === 'tabs' || row.type === 'people') {
      const offset = focused.offsetLeft;
      row.node.scrollLeft = Math.max(0, offset - row.node.clientWidth / 2);
    }
    Thumbnails.schedule();
    if (page.onMove) page.onMove(row.items[c], row);
  }
  function activate() {
    const row = page.rows[page.r];
    const item = row.items[row.c];
    if (row.type === 'field') focused.focus();
    else if (row.run) row.run(item);
    else item.run();
  }
  function stopEdit() {
    if (editing) editing.blur();
    editing = null;
  }
  function back() {
    if (editing) return stopEdit();
    if (pending && page) return cancel();
    if (stack.length) {
      show(stack.pop(), 'replace');
      return;
    }
    if (page && page.r > 0 && page.rows[0].type === 'nav') return move(0);
    if (Date.now() - lastBack < 2200) {
      if (window.webOSSystem && window.webOSSystem.close) window.webOSSystem.close();
      else window.close();
      return;
    }
    lastBack = Date.now();
    toast('Çıkmak için tekrar Geri tuşuna basın');
  }
  function key(e) {
    const k = e.keyCode || e.which;
    const isBack = k === 461 || k === 27 || (k === 8 && !editing);
    if (editing && !isBack && ![13,38,40].includes(k)) return;
    if (!isBack && ![13,32,37,38,39,40,415,19,413,412,417,179,427,428,457].includes(k)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat && (isBack || k === 13)) return;
    if (Cinema.active()) return Cinema.key(k, isBack, e.repeat);
    if (isBack) return back();
    if (pending || !page) return;
    const row = page.rows[page.r];
    if (k === 415 && row.type === 'rail' && page.quickPlay) return page.quickPlay(row.items[row.c].data);
    if (k === 457 && row.type === 'rail' && page.info) return page.info(row.items[row.c].data);
    if (editing) {
      stopEdit();
      if (k === 13) return row.items[0].submit();
    }
    if (k === 13 || k === 32 || k === 415) activate();
    else if (k === 37 || k === 39) move(page.r, row.c + (k === 37 ? -1 : 1));
    else if (k === 38 || k === 40) move(page.r + (k === 38 ? -1 : 1));
  }
  window.addEventListener('keydown', key, true);
  screen.addEventListener('wheel', e => {
    e.preventDefault();
    if (page && !editing && !pending && !Cinema.active()) move(page.r + Math.sign(e.deltaY));
  }, {passive: false});
  Diagnostics.watch($);
  return {el, button, backdrop, show, draw, toast, move, action, actions, field, rail, load, back,
    current: () => page, key};
})();
