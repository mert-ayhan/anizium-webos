'use strict';

// Ask Anizium for an episode the way its own embed page does: open the embed
// with the viewer's session and plan, then use the short-lived token from it.
// Anizium still decides what the account may watch.
var querystring = require('querystring');
var net = require('./net');
var media = require('./media');
var local = 'http://127.0.0.1:18420';
var embed = 'https://x.anizium.co';
var FAILED = 'Oynatıcı başlatılamadı.';

// The page carries a hex string, XORed with the key on its icon link.
function parse(html) {
  var icon = /<link\b[^>]*\brel=["']?icon["']?[^>]*>/i.exec(html);
  var key = icon && /\se="([^"]+)"/.exec(icon[0]);
  var value = /<script\b[^>]*>\s*_\s*=\s*"((?:[a-f0-9]{2})+)"\s*;?\s*<\/script>/i.exec(html);
  if (!key || !value) throw Error('Embed page changed');
  key = key[1];
  var text = value[1].replace(/../g, function (hex, i) {
    return '%' + ('0' + (parseInt(hex, 16) ^ key.charCodeAt(i / 2 % key.length)).toString(16)).slice(-2);
  });
  var data = JSON.parse(decodeURIComponent(text));
  if (typeof data.TOKEN !== 'string' || !/^https:\/\/api\.anizium\.(co|de)$/.test(data.API_HOST)) {
    throw Error('Embed page changed');
  }
  return data;
}

function seconds(time) {
  return typeof time === 'string' && /^\d+(:\d+){1,2}$/.test(time)
    ? time.split(':').reduce(function (sum, part) { return sum * 60 + Number(part); }, 0) : null;
}

function describe(data, keep) {
  var groups = data.groups || [];
  var subtitles = data.subtitles || [];
  var links = [];
  groups.forEach(function (group) {
    group.items.forEach(function (item) { links.push(String(item.link)); });
  });
  subtitles.forEach(function (item) {
    links.push(item.link + (item.link.indexOf('?') < 0 ? '?' : '&') + 'type=json');
  });
  var paths = media.register(links, keep);
  var next = 0;
  // Let the TV try a host the relay doesn't know. Older releases often can't.
  paths = paths.map(function (path, i) { return path || (/^https:\/\//.test(links[i]) ? links[i] : null); });
  groups = groups.map(function (group) {
    return {group: String(group.group), name: group.name, items: group.items.map(function (item) {
      return {quality: Number(item.quality), url: paths[next++]};
    }).filter(function (item) { return item.url; })};
  }).filter(function (group) { return group.items.length; });
  subtitles = subtitles.map(function (item) {
    return {group: String(item.group), name: item.name, url: paths[next++]};
  }).filter(function (item) { return item.url; });
  var opening = data.content && data.content.opening || {};
  var start = seconds(opening.start), end = seconds(opening.end);
  return {groups: groups, subtitles: subtitles,
    opening: start !== null && end > start ? {start: start, end: end} : null};
}

function lookup(body, agent, done) {
  var params = body.params || {};
  // Only the embed's own fields. Resume time stays on the TV.
  var query = {};
  ['u', 'site', 'lang', 'id', 'plan', 'skin', 'session', 'profile', 'season', 'episode', 'server'].forEach(function (key) {
    if (params[key] != null) query[key] = String(params[key]);
  });
  net.get(embed + '/embed?' + querystring.stringify(query), {Referer: local + '/', 'User-Agent': agent}, 262144,
    function (error, status, html) {
      var page;
      try {
        if (error || status !== 200) throw error || Error('HTTP ' + status);
        // A refused request is a short JSON message instead of a page.
        if (html[0] === '{') return done({error: String(JSON.parse(html).msg || FAILED)});
        page = parse(html);
      } catch (e) { return done({error: FAILED, detail: 'embed: ' + net.reason(e)}); }
      var source = {id: query.id, site: query.site, plan: query.plan, server: query.server};
      if (query.season != null && query.episode != null) {
        source.season = query.season;
        source.episode = query.episode;
      }
      // After a failed stream, ask for another host like the embed does.
      var failed = body.avoid && media.original(body.avoid);
      if (failed) {
        source.refresh = '1';
        source.avoid = net.target(failed).hostname;
      }
      source._ = Date.now();
      net.get(page.API_HOST + '/anime/source?' + querystring.stringify(source), {
        Accept: 'application/json', 'Cf-Control': page.TOKEN, language: query.lang || 'tr', user: query.u || '',
        'user-session': query.session || '', 'user-profile': query.profile || '',
        Origin: embed, Referer: embed + '/', 'User-Agent': agent
      }, 2097152, function (error, status, text) {
        var result;
        try {
          if (error) throw error;
          result = JSON.parse(text);
          if (!result.success) return done({error: String(result.msg || FAILED)});
          result = describe(result, body.avoid);
        } catch (e) { return done({error: FAILED, detail: 'source: HTTP ' + status + ' ' + net.reason(e)}); }
        done(result.groups.length ? result : {error: 'Oynatılabilecek bir kaynak bulunamadı.'});
      });
    });
}

module.exports = function source(req, res) {
  if (req.method !== 'POST' || req.headers.origin !== local ||
      !/^application\/json\b/.test(req.headers['content-type'] || '')) {
    res.writeHead(403);
    return res.end();
  }
  net.readText(req, 65536, function (text) {
    var body;
    try { body = JSON.parse(text); } catch (_) { body = null; }
    if (!body || typeof body !== 'object') {
      res.writeHead(400);
      return res.end();
    }
    lookup(body, String(req.headers['user-agent'] || ''), function (result) {
      res.writeHead(200, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
      res.end(JSON.stringify(result));
    });
  });
};
module.exports.parse = parse;
