// Loaded first and written in ES5, so it can also report a file that an old
// browser cannot run. Owners photograph this box: never show a session, search
// text or signed link in it.
window.Diagnostics = (function () {
  var lines = [], box = null, timer, holdUntil = 0;
  var oldBrowser = typeof window.fetch !== 'function';

  function clean(text) {
    return String(text).replace(/https?:\/\/([^\/\s"')]+)([^\s"')]*)/g, function (_, host, path) {
      return host === '127.0.0.1:18420' ? path.replace(/\?[^:]*/, '') : host;
    }).replace(/\?\S*/g, '').slice(0, 200);
  }
  function describe(e) {
    if (!e || typeof e !== 'object') return clean(e);
    if (!e.message && !e.stack) return 'success=false';
    var places = String(e.stack || '').match(/\/tv\/[\w.\/-]+:\d+(:\d+)?/g) || [];
    return clean((e.name || 'Error') + ': ' + e.message) +
      (places.length ? ' @ ' + places.slice(0, 2).join(' < ').replace(/\/tv\//g, '') : '');
  }
  function note(area, detail) {
    var line = area + ': ' + describe(detail);
    if (lines[lines.length - 1] === line) return;
    lines.push(line);
    if (lines.length > 5) lines.shift();
  }
  function show() {
    if (!lines.length || !document.body) return;
    if (!box) {
      box = document.createElement('div');
      box.id = 'diagnostics';
      // Styled here so that it is readable even without the stylesheet.
      box.style.cssText = 'position:fixed;z-index:20;right:2%;max-width:56%;padding:1vw 1.3vw;' +
        'background:#000;color:#fff;border:2px solid #646772;font:1.15vw/1.45 monospace;' +
        'white-space:pre-wrap;word-wrap:break-word;text-align:left;pointer-events:none';
      document.body.appendChild(box);
    }
    box.textContent = 'Teknik ayrıntı (bu kutunun fotoğrafını gönderebilirsin)\n' +
      'Anizium __VERSION__ | ' + navigator.userAgent + '\n' + lines.join('\n');
    // The player has its buttons at the bottom, other screens their title on top.
    var cinema = document.getElementById('cinema');
    var playing = cinema && !cinema.hidden;
    box.style.top = playing ? '2%' : 'auto';
    box.style.bottom = playing ? 'auto' : '14%';
    box.style.display = 'block';
    clearTimeout(timer);
    timer = setTimeout(hide, 60000);
  }
  function hide() {
    lines = [];
    if (box) box.style.display = 'none';
  }
  // Something worked. Keep an unexpected error up long enough to be read.
  function clear() {
    if (new Date().getTime() >= holdUntil) hide();
  }
  // Nobody sees these otherwise. On current TVs only show the ones that leave
  // the screen empty.
  function unexpected(area, detail) {
    note(area, detail);
    var screen = document.getElementById('screen');
    if (!oldBrowser && screen && screen.firstChild) return;
    holdUntil = new Date().getTime() + 60000;
    show();
  }
  window.onerror = function (message, file, line, column, error) {
    unexpected('kod', error && error.stack ? error : message + ' @ ' + file + ':' + line);
  };
  window.onunhandledrejection = function (e) { unexpected('söz', e.reason); };

  // Anizium's client drops the reason of a failed request.
  function watch($) {
    $(document).ajaxError(function (_, xhr, settings, thrown) {
      // An answer with a message is not a fault, and the player checks its own links.
      if (xhr.statusText === 'abort' || settings.type === 'HEAD' || (xhr.responseJSON && xhr.responseJSON.msg)) return;
      var local = settings.url.charAt(0) === '/' || settings.url.indexOf(location.origin + '/') === 0;
      var reason = local && xhr.getResponseHeader('X-Tv-Error');
      note('istek', settings.url.replace(/^https?:\/\/[^\/]+/, '').replace('/tv/api', '').replace(/\?.*$/, '').replace(/^\/tv\/media\/.*/, 'altyazı') +
        ' HTTP ' + xhr.status + ' ' + (reason || (thrown && thrown.name) || xhr.statusText || ''));
    });
    $.Deferred.exceptionHook = function (error) { note('kod', error); };
  }
  return {note: note, show: show, clear: clear, watch: watch};
})();
