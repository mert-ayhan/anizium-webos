'use strict';

// webOS 1 to 3 browsers have certificate stores from 2014 to 2016. There the
// web client sends its API requests through this relay instead.
var https = require('https');
var net = require('./net');
var local = 'http://127.0.0.1:18420';
var allowed = ['accept', 'content-type', 'cf-control', 'device', 'user-session', 'user-profile', 'language', 'site', 'user-agent'];

module.exports = function api(req, res, path) {
  var post = req.method === 'POST';
  function fail(status) {
    if (res.finished || res.headersSent) return res.destroy();
    res.writeHead(status);
    res.end();
  }
  if (!post && req.method !== 'GET') return fail(405);
  if (post && req.headers.origin !== local) return fail(403);
  var headers = {Origin: local, Referer: local + '/'};
  allowed.forEach(function (key) { if (req.headers[key]) headers[key] = req.headers[key]; });
  var options;
  try { options = net.target('https://api.anizium.co' + path, headers, req.method); } catch (_) { return fail(400); }
  net.readText(req, 65536, function (text) {
    if (text) headers['content-length'] = Buffer.byteLength(text);
    var request = https.request(options, function (upstream) {
      upstream.on('error', function () { fail(502); });
      upstream.on('aborted', function () { fail(502); });
      res.writeHead(upstream.statusCode, {
        'Content-Type': upstream.headers['content-type'] || 'application/json', 'Cache-Control': 'no-store'
      });
      upstream.pipe(res);
    });
    var timedOut = false;
    request.on('error', function (error) {
      net.explain(res, timedOut ? Error('Timeout') : error);
      fail(502);
    });
    request.setTimeout(14000, function () { timedOut = true; request.abort(); });
    request.end(text);
  });
};
