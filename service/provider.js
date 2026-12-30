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
    ['h',193], ['bt',32], ['yt',414], ['xt',285], ['kt',137], ['_t',47], ['zt',1752]
  ];
  let offset = 0;
  const code = functions.map(pair => {
    const start = source.indexOf('function ' + pair[0] + '(', offset);
    if (start < 0) throw Error('Missing provider client function');
    offset = start + pair[1];
    return source.slice(start, offset);
  }).join('\n');
  verify(code, '8aaed5fc91fc84f3170af70f40a6d14e1ccdf9bfa9d010f7fa0e971fefb9382d');
  return '(function(){var config;\n' + code + '\nwindow.aniziumRequest = _t;})();';
}

function embed(source) {
  verify(source, '550022ec52d0cb4726a5cbe88b652edf70f64fb6d2d71d61608f5f3c73d9d639');
  // Chrome 79 lacks optional chaining and nullish coalescing. The build
  // bundles Sucrase for the TV's Node runtime.
  const {transform} = require('sucrase');
  const code = source.replace('new URLSearchParams(location.search)', 'window.tvParams')
    .replace('/assets/vendor/artplayer-5.4.0.min.js', '/tv/vendor/art.js')
    .replace('/assets/vendor/hls-1.6.14.min.js', '/tv/vendor/hls.js')
    .replace('/assets/skin/artplayer.css?v=2', 'https://x.anizium.co/assets/skin/artplayer.css?v=2')
    .replace('backBufferLength: 60', 'backBufferLength: 15')
    .replace('maxBufferLength: 60', 'maxBufferLength: 24')
    .replace('maxMaxBufferLength: 120', 'maxMaxBufferLength: 45')
    .replace('maxBufferSize: 80', 'maxBufferSize: 32');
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
    const task = fetchSource(sources[name]).then(name === 'client' ? client : embed);
    cache.set(name, task);
    task.catch(() => cache.delete(name));
  }
  return cache.get(name);
};
