var Service = require("webos-service");
var http = require("http");
var fs = require("fs");
var path = require("path");
var media = require("./media");
var provider = require("./provider");

var service = new Service("co.anizium.tv.service");
var TARGET_ORIGIN = "https://x.anizium.co";
var PORT = 18420;
var server = null;
var listeningPort = null;
var tvDir = path.resolve(__dirname, "tv");
var fileCache = {};

var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8"
};

function sendCachedFile(res, filePath, cacheControl) {
  var key = filePath + "|" + (cacheControl || "");
  if (fileCache[key]) {
    var cached = fileCache[key];
    res.writeHead(200, cached.headers);
    res.end(cached.data);
    return;
  }
  fs.readFile(filePath, function (err, data) {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    var ext = path.extname(filePath).toLowerCase();
    var headers = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": cacheControl || "no-cache"
    };
    fileCache[key] = { headers: headers, data: data };
    res.writeHead(200, headers);
    res.end(data);
  });
}

function createLocalServer(callback) {
  if (server && listeningPort) {
    callback(null, listeningPort);
    return;
  }

  server = http.createServer(function (req, res) {
    var rawUrl = req.url || "/";
    var qIndex = rawUrl.indexOf("?");
    var pathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
    var search = qIndex === -1 ? "" : rawUrl.slice(qIndex);

    if (req.headers.host !== "127.0.0.1:" + PORT) {
      res.writeHead(403);
      res.end();
      return;
    }

    var script = /^\/tv\/vendor\/(client|embed)\.js$/.exec(pathname);
    if (script) {
      provider(script[1]).then(function (source) {
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-store",
          "Cross-Origin-Resource-Policy": "same-origin"
        });
        res.end(source);
      }, function () {
        res.writeHead(502, {"Cache-Control": "no-store"});
        res.end();
      });
      return;
    }

    if (pathname === "/tv/ping") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      });
      res.end(JSON.stringify({ok: true, version: require("./package.json").version}));
      return;
    }

    if (pathname === "/tv/media" || pathname.indexOf("/tv/media/") === 0) {
      media(req, res, pathname);
      return;
    }

    if (pathname.indexOf("/tv/") === 0) {
      var rel = pathname.slice(4).replace(/\.\./g, "");
      var resolved = path.resolve(tvDir, rel);
      if (resolved.indexOf(tvDir + path.sep) !== 0) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      var isVendor = pathname.indexOf("/tv/vendor/") === 0;
      sendCachedFile(
        res,
        resolved,
        isVendor ? "private, no-cache" : "no-store"
      );
      return;
    }

    if (
      pathname.indexOf("/assets/") === 0 ||
      pathname.indexOf("/landing/assets/") === 0 ||
      pathname === "/manifest.json" ||
      pathname === "/favicon.ico"
    ) {
      res.writeHead(301, {
        Location: TARGET_ORIGIN + rawUrl,
        "Cache-Control": "public, max-age=86400"
      });
      res.end();
      return;
    }

    if (pathname === "/landing" || pathname.indexOf("/landing/") === 0) {
      res.writeHead(302, { Location: "/login" + search });
      res.end();
      return;
    }

    sendCachedFile(res, path.join(tvDir, "shell.html"), "no-cache");
  });

  server.on("error", function (err) {
    if (err && err.code === "EADDRINUSE" && !listeningPort) {
      server = null;
      listeningPort = PORT;
      callback(null, PORT);
      return;
    }
    callback(err);
  });

  server.listen(PORT, "127.0.0.1", function () {
    listeningPort = server.address().port;
    callback(null, listeningPort);
  });
}

var keepAliveInterval = null;
function ensureKeepAlive() {
  if (keepAliveInterval) return;
  keepAliveInterval = setInterval(function () {}, 30000);
}

service.register("start", function (message) {
  ensureKeepAlive();
  createLocalServer(function (err, port) {
    if (err) {
      message.respond({ returnValue: false, errorText: String(err) });
      return;
    }
    message.respond({
      returnValue: true,
      port: port,
      url: "http://127.0.0.1:" + port
    });
  });
});

service.register("ping", function (message) {
  message.respond({
    returnValue: true,
    port: listeningPort || PORT
  });
});
