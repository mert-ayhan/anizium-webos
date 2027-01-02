'use strict';

// Keep media addresses in memory for the current episode only.
var https = require('https');
var randomBytes = require('crypto').randomBytes;
var net = require('./net');
var local = '127.0.0.1:18420';
var embed = 'https://x.anizium.co';
var playback = null;
var expiry;

function end(res, status) {
  if (res.finished) return;
  if (res.headersSent) return res.destroy();
  res.writeHead(status);
  res.end();
}

function renew() {
  clearTimeout(expiry);
  expiry = setTimeout(function () { playback = null; }, 2 * 60 * 60 * 1000);
  expiry.unref();
}

// Return a local path for each link, or null when the link isn't relayed.
function register(links, keep) {
  var prefix = '/tv/media/' + randomBytes(16).toString('hex') + '/';
  var files = {};
  // A refresh may still fall back to the source it replaces.
  if (playback && playback[keep]) {
    var old = keep.slice(0, keep.lastIndexOf('/') + 1);
    Object.keys(playback).forEach(function (path) {
      if (path.indexOf(old) === 0) files[path] = playback[path];
    });
  }
  var paths = links.map(function (link, i) {
    var video = /^https:\/\/[a-z0-9-]+\.aniziumserver\.[a-z]+\/[^\s#\\?]*\.(mp4|m3u8)(?:\?[^\s#\\]*)?$/i.exec(link);
    var subtitle = /^https:\/\/x\.anizium\.co\/[^\s#\\]*$/i.test(link);
    if (!video && !subtitle) return null;
    var path = prefix + i + '.' + (video ? video[1].toLowerCase() : 'json');
    files[path] = link;
    return path;
  });
  playback = files;
  renew();
  return paths;
}

// Map each VOD segment to a local path. Only the playlist can add segments.
function playlist(upstream, res, files, path, link) {
  net.readText(upstream, 1024 * 1024, function (text) {
    try {
      if (!/^#EXTM3U\s/.test(text) || /URI=|#EXT-X-(?:STREAM-INF|BYTERANGE)/.test(text)) throw Error();
      var host = net.target(link).hostname;
      var segments = [];
      var body = text.split(/\r?\n/).map(function (line) {
        // webOS 2 plays version 3 lists at most. What needs more is refused above.
        if (/^#EXT-X-VERSION:/.test(line)) return '#EXT-X-VERSION:3';
        if (!line || line[0] === '#') return line;
        var part = net.resolve(link, line);
        if (net.target(part).hostname !== host || segments.length >= 10000) throw Error();
        var name = path + '/' + segments.length + '.ts';
        segments.push([name, part]);
        return name;
      }).join('\n');
      if (!segments.length) throw Error();
      segments.forEach(function (pair) { files[pair[0]] = pair[1]; });
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.end(body);
    } catch (_) { end(res, 502); }
  });
}

function serve(req, res, path) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.host !== local) return end(res, 403);
  if (req.method === 'DELETE' && req.headers.origin === 'http://' + local) {
    if (playback && playback[path]) {
      clearTimeout(expiry);
      playback = null;
    }
    return end(res, 204);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(res, 405);
  var files = playback;
  var link = files && files[path];
  if (!link) return end(res, 404);
  renew();

  // Preserve the originating embed's origin-only referrer. Never forward
  // cookies, account headers, the embed query string or client-supplied hosts.
  var headers = {Referer: embed + '/'};
  var type = path.slice(path.lastIndexOf('.') + 1);
  if (type !== 'm3u8' && type !== 'json' && req.headers.range) {
    if (!/^bytes=(?:\d+-\d*|-\d+)$/.test(req.headers.range)) return end(res, 416);
    headers.Range = req.headers.range;
  }
  var target = net.target(link, headers, req.method);
  var request = https.request(target, function (upstream) {
    clearTimeout(check);
    upstream.on('error', function () { end(res, 502); });
    upstream.on('aborted', function () { end(res, 502); });
    var status = upstream.statusCode;
    if (status !== 200 && status !== 206) {
      end(res, status >= 400 ? status : 502);
      request.abort();
      return;
    }
    if (type === 'm3u8' && req.method === 'GET') return playlist(upstream, res, files, path, link);
    ['content-length', 'content-range', 'accept-ranges'].forEach(function (key) {
      if (upstream.headers[key]) res.setHeader(key, upstream.headers[key]);
    });
    res.statusCode = status;
    res.setHeader('Content-Type', {m3u8: 'application/vnd.apple.mpegurl', mp4: 'video/mp4',
      json: 'application/json; charset=utf-8'}[type] || 'video/mp2t');
    upstream.pipe(res);
  });
  // The player sends HEAD after a failure and waits six seconds for the cause.
  var progress = req.method === 'HEAD' && net.follow(request, target.hostname);
  var check = progress && setTimeout(function () {
    net.explain(res, progress());
    end(res, 504);
    request.abort();
  }, 5000);
  request.on('error', function (error) {
    clearTimeout(check);
    net.explain(res, progress ? progress(error) : error);
    end(res, 502);
  });
  request.setTimeout(60000, function () {
    // A paused native player may stop reading an MP4 until the viewer resumes.
    if (res.connection && res.connection.bufferSize) return;
    end(res, 504);
    request.abort();
  });
  res.on('close', function () { if (!res.finished) request.abort(); });
  request.end();
}

module.exports = serve;
module.exports.register = register;
module.exports.original = function (path) { return playback && playback[path] || null; };
