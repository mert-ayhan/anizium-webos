'use strict';

// The provider's browser code stays outside the repository and IPK. Only
// serve the verified request client to the local web view, never run it here.
var crypto = require('crypto');
var net = require('./net');
var SOURCE = 'https://anizium.co/klausBundle.js';
var waiting = null;
var cached = null;

function client(source) {
  // Pin just the HTTP client and its helpers. Changes to unrelated web
  // templates or the desktop router do not require a new TV build.
  var functions = [
    ['e',230], ['a',220], ['i',349], ['r',397], ['f',1767], ['g',290], ['v',121],
    ['h',193], ['St',32], ['Tt',414], ['At',285], ['Ct',137], ['Mt',47], ['Pt',2130]
  ];
  var offset = 0;
  var code = functions.map(function (pair) {
    var start = source.indexOf('function ' + pair[0] + '(', offset);
    if (start < 0) throw Error('Missing provider client function');
    offset = start + pair[1];
    return source.slice(start, offset);
  }).join('\n');
  // Node 0.10 hashes strings as Latin-1 unless told otherwise.
  if (crypto.createHash('sha256').update(code, 'utf8').digest('hex') !==
      'f4194fae97d216983a14848addcf94aaef6bbbfe5aae6a3f945eaa5f2cae3f57') {
    throw Error('Provider script changed. Review compatibility before updating the pin.');
  }
  return '(function(){var config;\n' + code + '\nwindow.aniziumRequest = Mt;})();';
}

function download(retry, done) {
  net.get(SOURCE, {}, 2000000, function (error, status, text) {
    if (!error && status !== 200) error = Error('Provider HTTP ' + status);
    // Wi-Fi may still be settling when the TV opens the app.
    if (error && retry) return setTimeout(function () { download(false, done); }, 1000);
    if (error) return done(error);
    try { text = client(text); } catch (e) { return done(e); }
    done(null, text);
  });
}

module.exports = function load(done) {
  if (cached) return done(null, cached);
  if (waiting) return waiting.push(done);
  waiting = [done];
  download(true, function (error, code) {
    var callbacks = waiting;
    waiting = null;
    if (!error) cached = code;
    callbacks.forEach(function (callback) { callback(error, code); });
  });
};
