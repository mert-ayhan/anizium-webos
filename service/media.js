'use strict';

// webOS 6 runs Node 8. Keep media URLs in memory for the current player only.
const https = require('https');
const URL = require('url').URL;
const randomBytes = require('crypto').randomBytes;
const local = '127.0.0.1:18420';
const embed = 'https://x.anizium.co';
const agent = new https.Agent({keepAlive: true, maxSockets: 8});
let playback;
let expiry;

function end(res, status) {
  if (res.finished) return;
  if (res.headersSent) return res.destroy();
  res.writeHead(status);
  res.end();
}

function readText(stream, limit, done) {
  let text = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    if (text.length <= limit) text += chunk;
  });
  stream.on('end', () => done(text.length <= limit ? text : ''));
}

function renew() {
  clearTimeout(expiry);
  expiry = setTimeout(() => { playback = null; }, 2 * 60 * 60 * 1000);
  expiry.unref();
}

function register(req, res) {
  if (req.headers.origin !== 'http://' + local ||
      req.headers['content-type'] !== 'application/json') return end(res, 403);
  readText(req, 65536, text => {
    try {
      const data = JSON.parse(text);
      if (data.embed !== embed || !Array.isArray(data.links) ||
          !data.links.length || data.links.length > 64) return end(res, 400);
      const prefix = '/tv/media/' + randomBytes(16).toString('hex') + '/';
      const files = new Map();
      // A refresh may still fall back to the source it replaces.
      if (playback && playback.has(data.keep)) {
        const old = data.keep.slice(0, data.keep.lastIndexOf('/') + 1);
        playback.forEach((url, path) => { if (path.startsWith(old)) files.set(path, url); });
      }
      const paths = data.links.map((link, i) => {
        const url = new URL(link);
        const ext = url.pathname.match(/\.(mp4|m3u8)$/i);
        if (!ext || url.username || url.password || url.hash ||
            !/^https:\/\/p\.aniziumserver\.(site|sbs)$/.test(url.origin)) throw Error();
        const path = prefix + i + ext[0].toLowerCase();
        files.set(path, url);
        return path;
      });
      playback = files;
      renew();
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(paths));
    } catch (_) { end(res, 400); }
  });
}

// Map each VOD segment to a local path. Only the playlist can add segments.
function playlist(upstream, res, files, path, url) {
  readText(upstream, 1024 * 1024, text => {
    try {
      if (!/^#EXTM3U\s/.test(text) || /URI=|#EXT-X-STREAM-INF/.test(text)) throw Error();
      const segments = [];
      const body = text.split(/\r?\n/).map(line => {
        if (!line || line[0] === '#') return line;
        const part = new URL(line, url);
        if (part.origin !== url.origin || part.username || part.password ||
            segments.length >= 10000) throw Error();
        const name = path + '/' + segments.length + '.ts';
        segments.push([name, part]);
        return name;
      }).join('\n');
      if (!segments.length) throw Error();
      segments.forEach(pair => files.set(pair[0], pair[1]));
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.end(body);
    } catch (_) { end(res, 502); }
  });
}

module.exports = function media(req, res, path) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.host !== local) return end(res, 403);
  if (req.method === 'POST' && path === '/tv/media') return register(req, res);
  if (req.method === 'DELETE' && req.headers.origin === 'http://' + local) {
    if (playback && playback.has(path)) {
      clearTimeout(expiry);
      playback = null;
    }
    return end(res, 204);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(res, 405);
  const files = playback;
  const url = files && files.get(path);
  if (!url) return end(res, 404);
  renew();

  // Preserve the originating embed's origin-only referrer. Never forward
  // cookies, account headers, the embed query string or client-supplied hosts.
  const headers = {Referer: embed + '/'};
  const manifest = path.endsWith('.m3u8');
  if (!manifest && req.headers.range) {
    if (!/^bytes=(?:\d+-\d*|-\d+)$/.test(req.headers.range)) return end(res, 416);
    headers.Range = req.headers.range;
  }
  const request = https.request({
    hostname: url.hostname, path: url.pathname + url.search, method: req.method, headers, agent
  }, upstream => {
    upstream.on('error', () => end(res, 502));
    upstream.on('aborted', () => end(res, 502));
    const status = upstream.statusCode;
    if (status !== 200 && status !== 206) {
      end(res, status >= 400 ? status : 502);
      upstream.destroy();
      return;
    }
    if (manifest && req.method === 'GET') return playlist(upstream, res, files, path, url);
    for (const key of ['content-length', 'content-range', 'accept-ranges']) {
      if (upstream.headers[key]) res.setHeader(key, upstream.headers[key]);
    }
    res.statusCode = status;
    res.setHeader('Content-Type', manifest ? 'application/vnd.apple.mpegurl' :
      path.endsWith('.mp4') ? 'video/mp4' : 'video/mp2t');
    upstream.pipe(res);
  });
  request.on('error', () => end(res, 502));
  request.setTimeout(60000, () => {
    // A paused native player may stop reading an MP4 until the viewer resumes.
    if (res.connection && res.connection.bufferSize) return;
    end(res, 504);
    request.abort();
  });
  res.on('close', () => { if (!res.finished) request.abort(); });
  request.end();
};
