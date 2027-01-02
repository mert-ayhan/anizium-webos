// Bundled into one ES5 file by scripts/build.cjs. core-js only fills gaps, so
// current TVs keep their native versions.
window.legacyTV = typeof window.fetch !== 'function';

require('core-js/modules/es.symbol');
require('core-js/modules/es.symbol.iterator');
require('core-js/modules/es.object.to-string');
require('core-js/modules/es.object.assign');
require('core-js/modules/es.object.entries');
require('core-js/modules/es.array.iterator');
require('core-js/modules/es.array.from');
require('core-js/modules/es.array.find');
require('core-js/modules/es.array.find-index');
require('core-js/modules/es.array.includes');
require('core-js/modules/es.string.iterator');
require('core-js/modules/es.string.includes');
require('core-js/modules/es.string.pad-start');
require('core-js/modules/es.string.replace-all');
require('core-js/modules/es.number.constructor');
require('core-js/modules/es.number.is-finite');
require('core-js/modules/es.math.sign');
require('core-js/modules/es.map');
require('core-js/modules/es.set');
require('core-js/modules/es.weak-map');
require('core-js/modules/es.promise');
require('core-js/modules/web.dom-collections.iterator');
require('core-js/modules/web.url-search-params');

(function () {
  if (!window.TextEncoder) {
    window.TextEncoder = function () {};
    window.TextEncoder.prototype.encode = function (text) {
      var bytes = unescape(encodeURIComponent(text));
      var out = new Uint8Array(bytes.length);
      for (var i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
      return out;
    };
  }

  // Anizium's client signs requests with the weekday in Istanbul. webOS 1 and 2
  // ignore the time zone option, and webOS 3 and 4 predate Turkey's move to
  // UTC+3 in 2016.
  var format = Date.prototype.toLocaleString;
  Date.prototype.toLocaleString = function (locale, options) {
    if (options && options.timeZone === 'Europe/Istanbul' && options.weekday === 'long') {
      return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
        new Date(this.getTime() + 3 * 60 * 60 * 1000).getUTCDay()];
    }
    return format.apply(this, arguments);
  };

  if (!Element.prototype.remove) {
    Element.prototype.remove = function () {
      if (this.parentNode) this.parentNode.removeChild(this);
    };
  }
  // Early WebKit ignores the second argument of classList.toggle().
  var probe = document.createElement('i');
  probe.classList.toggle('x', false);
  if (probe.classList.contains('x')) {
    var toggle = DOMTokenList.prototype.toggle;
    DOMTokenList.prototype.toggle = function (name, force) {
      if (arguments.length < 2) return toggle.call(this, name);
      this[force ? 'add' : 'remove'](name);
      return !!force;
    };
  }

  // Keep the local service alive while this page is open.
  try {
    // WebKit on webOS 1 and 2 reports typeof "object" for this constructor.
    if (window.PalmServiceBridge) {
      var bridge = new window.PalmServiceBridge();
      bridge.onservicecallback = function () {};
      bridge.call('luna://co.anizium.tv.service/start', JSON.stringify({subscribe: true}));
      window.__aniziumServiceBridge = bridge;
    }
  } catch (e) {}
  setInterval(function () {
    var ping = new XMLHttpRequest();
    ping.open('GET', '/tv/ping?' + Date.now());
    ping.send();
  }, 25000);
})();
