'use strict';

// Keep the embed's normal user, profile, subscription and source checks.
// Only copy the two inert bootstrap values, never run scripts from the HTML.
(async () => {
  const host = window.frameElement;
  if (!host || !host.options) return;
  window.addEventListener('keydown', parent.UIKey, true);
  window.tvParams = new URLSearchParams(host.options);
  // The webOS window already fills the TV. Nested fullscreen steals remote keys.
  localStorage.setItem('art_player_playing_auto_fullscreen', 'false');
  // Let the viewer decide whether to skip openings and credits.
  localStorage.setItem('art_player_opening_auto_skip', 'false');
  localStorage.setItem('art_player_next_auto_skip', 'false');
  const fail = () => host.failed('Oynatıcı başlatılamadı.');
  // The embed hides its own HLS error notice. Listen before the initial
  // playlist finishes loading, including after a quality change.
  let observed;
  document.addEventListener('loadstart', event => {
    const hls = window.player && window.player.hls;
    if (event.target.tagName !== 'VIDEO' || !hls || observed === hls) return;
    observed = hls;
    hls.on(window.Hls.Events.ERROR, (event, error) => {
      if (!error.fatal || error.details !== 'manifestLoadError' || !error.response) return;
      const code = error.response.code;
      if (code !== 401 && code !== 403) return;
      // Let HLS finish dispatching before the parent destroys the player.
      setTimeout(() => {
        if (window.player && window.player.hls === hls) host.denied(code);
      }, 0);
    });
  }, true);
  window.alert = fail;
  try {
    const response = await fetch('https://x.anizium.co/embed?' + window.tvParams, {
      cache:'no-store', referrerPolicy:'origin'
    });
    const embed = new URL(response.url);
    if (!response.ok || embed.origin !== 'https://x.anizium.co' || embed.pathname !== '/embed') return fail();
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const icon = doc.querySelector('link[rel="icon"][e]');
    const script = Array.from(doc.scripts).find(s => !s.src && /^\s*_\s*=/.test(s.textContent));
    const value = script && script.textContent.match(/^\s*_\s*=\s*"([a-f0-9]+)"\s*;?\s*$/i);
    if (!icon || !value) return fail();
    document.querySelector('link[rel="icon"]').setAttribute('e', icon.getAttribute('e'));
    window._ = value[1];
    const client = document.createElement('script');
    client.src = '/tv/vendor/embed.js';
    client.onerror = fail;
    // The embed loads available sources asynchronously. Keep its audio and
    // quality selection intact by adapting links before it builds the menus.
    client.onload = () => {
      const play = window.artPlayer;
      const originals = new Map();
      async function relay(groups, keep) {
        const items = groups.flatMap(group => group.items)
          .filter(item => /^https:\/\/p\.aniziumserver\.(sbs|site)\//i.test(item.link));
        if (!items.length) return;
        const result = await fetch('/tv/media', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({embed:embed.origin, links:items.map(item => item.link), keep})
        });
        if (!result.ok) throw Error('relay');
        const paths = await result.json();
        host.mediaPath = paths[0];
        items.forEach((item, i) => {
          const link = location.origin + paths[i];
          originals.set(link, item.link);
          item.link = link;
        });
      }
      window.artPlayer = async data => {
        // After a stall the embed asks for new links and plays them directly.
        // Report the real host it should avoid, then relay the replacements.
        const refresh = window._.refreshSources;
        if (refresh) window._.refreshSources = async url => {
          const sources = await refresh(originals.get(url) || url);
          if (sources) await relay(sources.groups, new URL(url).pathname);
          return sources;
        };
        try { await relay(data.groups); } catch (_) { return fail(); }
        return play(data);
      };
    };
    document.head.appendChild(client);
  } catch (e) { fail(); }
})();
