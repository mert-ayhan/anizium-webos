'use strict';

// webOS 1 and 2 run Node 0.10, webOS 3 and 4 run Node 0.12. Files in this
// folder are packaged as written, so keep them in ES5 without newer APIs.
var https = require('https');
var url = require('url');

var options = {keepAlive: true, maxSockets: 8};
// Those releases predate the certificate authorities Anizium's servers use.
if (parseInt(process.version.slice(1), 10) < 8) options.ca = require('./ca.json');
var agent = new https.Agent(options);

function target(link, headers, method) {
  var parts = /^https:\/\/([a-z0-9.-]+)(\/[^\s#\\]*)?$/i.exec(link);
  if (!parts) throw Error('Invalid address');
  return {hostname: parts[1].toLowerCase(), path: parts[2] || '/', method: method || 'GET', headers: headers || {}, agent: agent};
}

function readText(stream, limit, done) {
  var text = '';
  stream.setEncoding('utf8');
  stream.on('data', function (chunk) {
    if (text.length <= limit) text += chunk;
  });
  stream.on('end', function () { done(text.length <= limit ? text : ''); });
}

// done(error, status, text) runs exactly once.
function get(link, headers, limit, done) {
  var finished = false;
  function finish(error, status, text) {
    if (finished) return;
    finished = true;
    done(error, status, text);
  }
  var request = https.request(target(link, headers), function (res) {
    res.on('error', finish);
    res.on('aborted', function () { finish(Error('Response interrupted')); });
    readText(res, limit, function (text) { finish(null, res.statusCode, text); });
  });
  request.on('error', finish);
  request.setTimeout(12000, function () {
    finish(Error('Timeout'));
    request.abort();
  });
  request.end();
}

// A short cause for the TV screen. Parser messages can quote the reply.
function reason(error) {
  error = error || {};
  var text = error.code || (error.name === 'SyntaxError' ? error.name : error.message) || 'Error';
  return String(text).replace(/[^ -~]/g, ' ').slice(0, 120);
}
function explain(res, error) {
  if (!res.headersSent) res.setHeader('X-Tv-Error', reason(error));
}

exports.reason = reason;
exports.explain = explain;
exports.target = target;
exports.readText = readText;
exports.get = get;
exports.resolve = url.resolve;
