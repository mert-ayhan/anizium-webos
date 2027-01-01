'use strict';

// The provider's browser code stays outside the repository and IPK. Only
// serve verified scripts to the local web view, never execute them in Node.
const https = require('https');
const crypto = require('crypto');
const sources = {
  client: 'https://anizium.co/klausBundle.js',
  embed: 'https://x.anizium.co/assets/js/index.js'
};
const cache = new Map();

function verify(source, digest) {
  if (crypto.createHash('sha256').update(source).digest('hex') !== digest) {
    throw Error('Provider script changed. Review compatibility before updating the pin.');
  }
}

function client(source) {
  // Pin just the HTTP client and its helpers. Changes to unrelated web
  // templates or the desktop router do not require a new TV build.
  const functions = [
    ['e',230], ['a',220], ['i',349], ['r',397], ['f',1767], ['g',290], ['v',121],
    ['h',193], ['St',32], ['Tt',414], ['At',285], ['Ct',137], ['Mt',47], ['Pt',2130]
  ];
  let offset = 0;
  const code = functions.map(pair => {
    const start = source.indexOf('function ' + pair[0] + '(', offset);
    if (start < 0) throw Error('Missing provider client function');
    offset = start + pair[1];
    return source.slice(start, offset);
  }).join('\n');
  verify(code, 'f4194fae97d216983a14848addcf94aaef6bbbfe5aae6a3f945eaa5f2cae3f57');
  return '(function(){var config;\n' + code + '\nwindow.aniziumRequest = Mt;})();';
}

function embed(source) {
  verify(source, 'ab8a3886df9d5f1bd71cb0442abb2d31d052603b0e2674baa97eba3cb874130b');
  // Chrome 79 lacks optional chaining and nullish coalescing. The build
  // bundles Sucrase for the TV's Node runtime.
  const {transform} = require('sucrase');
  const code = source.replace('new URLSearchParams(location.search)', 'window.tvParams')
    .replace('/assets/vendor/artplayer-5.4.0.min.js', '/tv/vendor/art.js')
    .replace('/assets/vendor/hls-1.6.14.min.js', '/tv/vendor/hls.js')
    .replace('/assets/skin/artplayer.css?v=2', 'https://x.anizium.co/assets/skin/artplayer.css?v=2');
  return transform(code, {transforms:[]}).code;
}

function fetchSource(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, res => {
      res.on('error', reject);
      res.on('aborted', () => reject(Error('Provider response interrupted')));
      if (res.statusCode !== 200) {
        res.destroy();
        return reject(Error('Provider HTTP ' + res.statusCode));
      }
      let source = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        source += chunk;
        if (source.length > 2000000) res.destroy(Error('Unexpected script size'));
      });
      res.on('end', () => resolve(source));
    });
    request.on('error', reject);
    request.setTimeout(12000, () => request.destroy(Error('Provider timeout')));
  });
}

module.exports = function load(name) {
  if (name !== 'client' && name !== 'embed') return Promise.reject(Error('Unknown script'));
  if (!cache.has(name)) {
    // Wi-Fi may still be settling when the TV opens the app.
    const task = fetchSource(sources[name])
      .catch(() => new Promise(resolve => setTimeout(resolve, 1000)).then(() => fetchSource(sources[name])))
      .then(name === 'client' ? client : embed);
    cache.set(name, task);
    task.catch(() => cache.delete(name));
  }
  return cache.get(name);
};
