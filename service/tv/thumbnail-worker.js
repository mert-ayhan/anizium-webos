'use strict';

// Some banners decode to 32 MB each. Keep one full-sized decode off the UI
// thread and transfer only the downsampled bitmap to the catalogue.
const jobs = new Map();
let decoding = Promise.resolve();

self.onmessage = async ({data}) => {
  const {url, cancel} = data;
  if (cancel) {
    const current = jobs.get(url);
    if (current) current.abort();
    jobs.delete(url);
    return;
  }
  const controller = new AbortController();
  jobs.set(url, controller);
  const timer = setTimeout(() => controller.abort(), 12500);
  try {
    const response = await fetch(url, {signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer'});
    if (!response.ok) throw Error('image');
    const blob = await response.blob();
    clearTimeout(timer);
    const task = decoding.then(async () => {
      if (jobs.get(url) !== controller) return;
      const bitmap = await createImageBitmap(blob, {resizeWidth:352, resizeHeight:198, resizeQuality:'low'});
      if (jobs.get(url) === controller) self.postMessage({url, bitmap}, [bitmap]);
      else bitmap.close();
    });
    decoding = task.catch(() => {});
    await task;
  } catch (_) {
    if (jobs.get(url) === controller) self.postMessage({url});
  } finally {
    clearTimeout(timer);
    if (jobs.get(url) === controller) jobs.delete(url);
  }
};
