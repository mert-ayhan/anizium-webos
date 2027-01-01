'use strict';

const Thumbnails = (() => {
  const cache = new Map();
  const pending = new Set();
  let wanted = new Map(), timer, worker;
  let loading = false;
  // Without a worker, decode one image at a time to spare the TV's memory.
  function next() {
    loading = false;
    pump();
  }
  function draw(canvas, bitmap, done) {
    if (bitmap) canvas.getContext('2d').drawImage(bitmap, 0, 0);
    else {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (document.contains(canvas)) canvas.getContext('2d').drawImage(img, 0, 0, 352, 198);
        if (done) done();
      };
      img.onerror = () => {
        if (!document.contains(canvas) || !canvas.fallback || img.src === canvas.fallback) return done && done();
        img.src = canvas.fallback;
      };
      img.src = canvas.source;
    }
    canvas.done = true;
  }
  function pump() {
    for (const [url, nodes] of wanted) {
      if (pending.size >= 3) break;
      if (pending.has(url)) continue;
      if (!worker) {
        if (loading) break;
        loading = true;
        wanted.delete(url);
        nodes.forEach((n, i) => draw(n, null, i ? null : next));
        break;
      } else {
        pending.add(url);
        worker.postMessage({url});
      }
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
    for (const url of pending) {
      if (next.has(url)) continue;
      if (worker) worker.postMessage({url, cancel:true});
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
  // webOS 5 added everything the worker needs.
  if (window.createImageBitmap && window.AbortController) try {
    worker = new Worker('/tv/thumbnail-worker.js');
    worker.onmessage = ({data}) => {
      const {url, bitmap} = data;
      pending.delete(url);
      if (bitmap) {
        if (cache.size >= 48) {
          const first = cache.keys().next().value;
          cache.get(first).close();
          cache.delete(first);
        }
        cache.set(url, bitmap);
      }
      const nodes = wanted.get(url) || [];
      for (const node of nodes) if (document.contains(node)) draw(node, bitmap);
      wanted.delete(url);
      pump();
    };
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      pending.clear();
      sync();
    };
  } catch (_) { worker = null; }
  return {add, schedule, sync};
})();
