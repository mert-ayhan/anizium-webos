'use strict';

const Thumbnails = (() => {
  const cache = new Map();
  const pending = new Set();
  let wanted = new Map(), timer, worker;
  // WebKit in webOS 1 and 2 cannot open WebP, the format of most covers. Ask
  // Anizium's image host for small JPEGs there. Each new size counts towards
  // its monthly limit, so TVs that can open WebP keep the originals.
  const webkit = !/Chrome\//.test(navigator.userAgent);
  const host = 'https://x.anizium.co/';
  function sources(url, size) {
    if (!url) return [];
    return webkit && url.indexOf(host + 'assets/') === 0
      ? [host + 'cdn-cgi/image/' + size + ',format=baseline-jpeg/' + url.slice(host.length), url] : [url];
  }
  // Try each address in turn. done() gets nothing when none of them works.
  function load(urls, done) {
    const img = new Image();
    let timer;
    function end(result) {
      img.onload = img.onerror = null;
      done(result);
    }
    function next() {
      clearTimeout(timer);
      const url = urls.shift();
      if (!url) return end();
      timer = setTimeout(next, 12500);
      img.src = url;
    }
    img.onload = () => {
      clearTimeout(timer);
      end(img);
    };
    img.onerror = next;
    next();
  }
  function shrink(url, fallback) {
    const size = 'width=352,height=198,fit=cover';
    load(sources(url, size).concat(sources(fallback, size)), img => {
      let picture;
      if (img) {
        picture = document.createElement('canvas');
        picture.width = 352;
        picture.height = 198;
        picture.getContext('2d').drawImage(img, 0, 0, 352, 198);
      }
      finish(url, picture);
    });
  }
  function draw(canvas, picture) {
    if (picture) canvas.getContext('2d').drawImage(picture, 0, 0);
    else if (worker) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (document.contains(canvas)) canvas.getContext('2d').drawImage(img, 0, 0, 352, 198);
      };
      img.onerror = () => {
        if (!document.contains(canvas) || !canvas.fallback || img.src === canvas.fallback) return;
        img.src = canvas.fallback;
      };
      img.src = canvas.source;
    }
    canvas.done = true;
  }
  function finish(url, picture) {
    pending.delete(url);
    if (picture) {
      if (cache.size >= 48) {
        const first = cache.keys().next().value;
        const old = cache.get(first);
        if (old.close) old.close();
        cache.delete(first);
      }
      cache.set(url, picture);
    }
    const nodes = wanted.get(url) || [];
    for (const node of nodes) if (document.contains(node)) draw(node, picture);
    wanted.delete(url);
    pump();
  }
  function pump() {
    for (const [url, nodes] of wanted) {
      // Full-sized pictures load one at a time to spare the TV's memory.
      if (pending.size >= (worker || webkit ? 3 : 1)) break;
      if (pending.has(url)) continue;
      pending.add(url);
      if (worker) worker.postMessage({url});
      else shrink(url, nodes[0].fallback);
    }
  }
  function sync() {
    const next = new Map();
    const visible = Array.from(document.querySelectorAll('#screen:not([hidden]) canvas'));
    // The row above the focused rail is mounted for fast backtracking, but
    // should never fill the network queue before the current selection.
    const focused = document.querySelector('#screen .tile.focus');
    if (focused) {
      const rail = focused.parentNode;
      const first = visible.findIndex(node => rail.contains(node));
      if (first > 0) visible.push(...visible.splice(0, first));
      const chosen = visible.findIndex(node => focused.contains(node));
      if (chosen > 0) visible.unshift(visible.splice(chosen, 1)[0]);
    }
    for (const node of visible) {
      if (node.done) continue;
      const url = node.source;
      if (cache.has(url)) { draw(node, cache.get(url)); continue; }
      if (!next.has(url)) next.set(url, []);
      next.get(url).push(node);
    }
    wanted = next;
    if (worker) for (const url of pending) {
      if (next.has(url)) continue;
      worker.postMessage({url, cancel:true});
      pending.delete(url);
    }
    pump();
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(sync, 85);
  }
  function add(parent, item) {
    const node = document.createElement('canvas');
    node.width = 352;
    node.height = 198;
    node.source = item.image;
    node.fallback = item.fallback;
    parent.appendChild(node);
    const bitmap = cache.get(item.image);
    if (bitmap) {
      cache.delete(item.image);
      cache.set(item.image, bitmap);
      draw(node, bitmap);
    }
  }
  // A large picture behind the text, as a background.
  function background(node, url, width) {
    const show = image => { node.style.backgroundImage = image ? 'url("' + image + '")' : ''; };
    const urls = sources(url, 'width=' + width + ',fit=scale-down');
    node.source = url;
    if (urls.length < 2) return show(url);
    show();
    load(urls, img => { if (node.source === url) show(img && img.src); });
  }
  // webOS 5 added everything the worker needs.
  if (window.createImageBitmap && window.AbortController) try {
    worker = new Worker('/tv/thumbnail-worker.js');
    worker.onmessage = ({data}) => finish(data.url, data.bitmap);
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      pending.clear();
      sync();
    };
  } catch (_) { worker = null; }
  return {add, background, schedule, sync};
})();
