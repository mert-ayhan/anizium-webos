/* Chrome 79 (webOS 6.x) polyfills + Anizium TV boot guards */
(function () {
  if (typeof window.globalThis === "undefined") {
    window.globalThis = window;
  }

  if (!String.prototype.replaceAll) {
    String.prototype.replaceAll = function (search, replacement) {
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError("replaceAll must be called with a global RegExp");
        }
        return this.replace(search, replacement);
      }
      var str = String(this);
      var needle = String(search);
      if (needle === "") {
        return str.split("").join(String(replacement));
      }
      if (typeof replacement === "function") {
        var out = "";
        var pos = 0;
        var idx;
        while ((idx = str.indexOf(needle, pos)) !== -1) {
          out += str.slice(pos, idx) + String(replacement(needle, idx, str));
          pos = idx + needle.length;
        }
        return out + str.slice(pos);
      }
      return str.split(needle).join(String(replacement));
    };
  }

  if (!Array.prototype.at) {
    Array.prototype.at = function (n) {
      n = Math.trunc(n) || 0;
      if (n < 0) n += this.length;
      if (n < 0 || n >= this.length) return undefined;
      return this[n];
    };
  }

  if (!String.prototype.at) {
    String.prototype.at = function (n) {
      n = Math.trunc(n) || 0;
      if (n < 0) n += this.length;
      if (n < 0 || n >= this.length) return undefined;
      return this.charAt(n);
    };
  }

  if (!Object.hasOwn) {
    Object.hasOwn = function (obj, prop) {
      return Object.prototype.hasOwnProperty.call(obj, prop);
    };
  }

  if (typeof Promise !== "undefined" && !Promise.allSettled) {
    Promise.allSettled = function (promises) {
      return Promise.all(
        Array.prototype.map.call(promises, function (p) {
          return Promise.resolve(p).then(
            function (value) { return { status: "fulfilled", value: value }; },
            function (reason) { return { status: "rejected", reason: reason }; }
          );
        })
      );
    };
  }

  if (window.parent !== window) return;
  /* Keep the local webOS JS service alive while this shell is active */
  function keepServiceAlive() {
    try {
      if (typeof window.PalmServiceBridge === "function") {
        var bridge = new window.PalmServiceBridge();
        bridge.onservicecallback = function () {};
        bridge.call(
          "luna://co.anizium.tv.service/start",
          JSON.stringify({ subscribe: true })
        );
        window.__aniziumServiceBridge = bridge;
      }
    } catch (e) {}
  }

  keepServiceAlive();
  setInterval(function () {
    try {
      fetch("/tv/ping", { cache: "no-store" }).catch(function () {});
    } catch (e) {}
  }, 25000);
})();
