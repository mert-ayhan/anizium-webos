'use strict';

window.apiHost = [window.legacyTV ? location.origin + '/tv/api' : 'https://api.anizium.co'];
window.adminHost = 'https://x.anizium.co';
window._klaus = {site: 'main', language_value: 'tr'};
window._cache_links = {};
$.ajaxSetup({timeout: 14500});

async function request(link, params, body) {
  const data = await window.aniziumRequest({
    link, method: body ? 'post' : 'get', params, body, body_json: true, body_encrypt: !!body
  });
  if (!data || !data.success) throw {userMessage: data && data.msg};
  return data;
}

const Catalog = (() => {
  const {action, actions, rail, field, load, show, toast} = UI;
  let user, homePage, watchPage, continuing = [], lastAdded = [], collections = [];
  const details = new Map();
  const previews = new WeakMap();
  const storage = localStorage;
  const positionKey = (id, s, e) => [id, s, e].join('/');
  const positions = new Map();
  const same = (x, y) => String(x) === String(y);
  const episodeText = x => x.episode != null ? x.season + '. Sezon    ' + x.episode + '. Bölüm' : '';
  const picture = x => x.banner || x.details_banner || x.poster;
  const progress = x => x.time ? 100 * x.time / (60 * (x.run_time || 24)) : 0;

  function start() {
    if (typeof window.aniziumRequest !== 'function') {
      Diagnostics.note('istemci', window.clientError || 'yanıt yok');
      Diagnostics.show();
      return show({kind:'account', title:'Anizium istemcisi yüklenemedi. Bağlantıyı veya güncellemeleri kontrol et.',
        rows:[actions([action('Tekrar Dene', () => location.reload())])]}, 'root');
    }
    if (!storage.getItem('user_session')) return login();
    load(() => request('/user/get').catch(e => {
      if (e.userMessage && /oturum|geçersiz|session/i.test(e.userMessage)) return null;
      throw e;
    }), response => {
      if (!response) return login();
      user = response.data;
      if (!user.profiles.some(p => same(p.ID, storage.getItem('user_profile')))) profiles(true);
      else home();
    }, 'Profil yükleniyor…');
  }
  function login() {
    const email = field('E-posta veya kullanıcı adı', 'text', () => UI.move(1));
    const password = field('Şifre', 'password', submit);
    function submit() {
      const value = email.items[0].value.trim();
      const pass = password.items[0].value;
      if (!value || !pass) return toast('Kullanıcı adını ve şifreni gir.');
      load(() => request('/user/login', null, {value, password: pass}), result => {
        if (!result.session) return toast('Oturum açılamadı.');
        storage.setItem('user_session', result.session);
        storage.removeItem('user_profile');
        password.items[0].value = '';
        password.node.firstChild.value = '';
        start();
      }, 'Giriş yapılıyor…');
    }
    show({kind: 'account', title: 'Anizium’a giriş yap', rows: [email, password, actions([action('Giriş Yap', submit)])]}, 'root');
  }
  function profiles(initial = false) {
    function select(p) {
      if (!initial && same(p.ID, storage.getItem('user_profile'))) return UI.back();
      function enter() {
        storage.setItem('user_profile', p.ID);
        details.clear();
        positions.clear();
        continuing = [];
        homePage = null;
        watchPage = null;
        home();
      }
      if (!p.pin) return enter();
      const pin = field('Profil PIN’i', 'password', check);
      function check() {
        if (pin.items[0].value === String(p.pin)) enter();
        else toast('PIN doğru değil.');
      }
      show({kind:'account', title:p.name, rows:[pin, actions([action('Devam Et', check), action('Geri', UI.back)])]});
    }
    const choices = user.profiles.map(p => ({
      label:p.name, image:p.avatar_link, active:same(p.ID, storage.getItem('user_profile')), run:() => select(p)
    }));
    const buttons = [action('Oturumu Kapat', () => {
      show({kind:'account', title:'Bu TV’de oturum kapatılsın mı?', rows:[actions([
        action('Vazgeç', UI.back), action('Oturumu Kapat', () => {
          ['user_session','user_profile','user_data'].forEach(k => storage.removeItem(k));
          location.replace('/');
        })
      ])]});
    })];
    if (!initial) buttons.unshift(action('Geri', UI.back, 'back'));
    show({kind:'account', title:'Kim izliyor?', rows:[actions(choices, 'people', Math.max(0, choices.findIndex(x => x.active))), actions(buttons)]}, initial ? 'root' : 'push');
  }
  function nav(index) {
    const items = [
      action('Ana Sayfa', () => show(homePage, 'root')),
      action('Ara', () => search(), 'search'),
      action('Listem', () => list(), 'list'),
      action('Profil', () => profiles(), 'profile')
    ];
    items[index].active = true;
    return actions(items, 'nav', index);
  }
  function card(x) {
    return {label:x.name, meta:episodeText(x) || x.release_year || '', image:picture(x),
      fallback:x.poster, progress:progress(x), data:x};
  }
  function row(label, data, direct = false) {
    return rail(label, data.map(card), t => direct ? play(t.data) : detail(t.data));
  }
  async function history() {
    const reply = await request('/page/keep-watching').catch(() => ({}));
    const items = reply.data || [];
    // Check the whole rail, including off-screen titles, before choosing the
    // hero. Limit parallel requests and keep entries when details are offline.
    const series = items.filter(x => x.episode != null || x.type === 'series');
    const page = homePage;
    async function worker() {
      while (series.length && page === homePage) {
        const x = series.shift();
        const result = await info(x).catch(() => null);
        if (result) previews.set(x, result);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return items;
  }
  function home() {
    load(() => Promise.all([
      request('/page/home'),
      history(),
      request('/page/last-added-episodes', {page:1}).catch(() => ({}))
    ]), ([main, ongoing, latest]) => {
      continuing = ongoing;
      lastAdded = latest.page ? latest.page.data : [];
      collections = (main.special_list || []).filter(group => group.data && group.data.length);
      if (main.settlement_top && main.settlement_top.length) collections.push({name:'Gündemde', data:main.settlement_top});
      if (main.settlement_middle && main.settlement_middle.length) collections.push({name:'Keşfet', data:main.settlement_middle});
      if (main.settlement_lower && main.settlement_lower.length) collections.push({name:'Diğer Animeler', data:main.settlement_lower});
      homePage = {kind:'home', r:1, quickPlay:play, info:detail};
      updateHome();
      show(homePage, 'root');
    }, 'Ana sayfa yükleniyor…');
  }
  function updateHome() {
    // Filtering is local to the home screen. Retain all profile bookmarks
    // so a completed series can still be found and replayed in the catalogue.
    const visible = continuing.filter(x => {
      const result = previews.get(x);
      return !result || !result.episodes.length || !result.episodes.every(e => finished(result.data, e));
    });
    let top = visible[0] || lastAdded[0] || (collections[0] && collections[0].data[0]);
    const rows = [nav(0)];
    if (top) rows.push(actions([
      action(visible.length ? 'İzlemeye Devam Et' : 'Oynat', () => play(top), 'play'),
      action('Detaylar', () => detail(top), 'info')
    ]));
    if (visible.length) {
      const line = row('İzlemeye Devam Et', visible, true);
      rows.push(line);
      for (const tile of line.items) {
        const result = previews.get(tile.data);
        if (!result) continue;
        const {episode} = choice(result, tile.data);
        if (!episode) continue;
        tile.meta = episodeText(episode);
        tile.progress = progress({time:resumeTime(result.data, episode),
          run_time:episode.seconds / 60 || episode.duration});
      }
    }
    if (lastAdded.length) rows.push(row('Son Eklenen Bölümler', lastAdded));
    for (const group of collections) rows.push(row(group.name, group.data));
    const old = homePage.rows || [];
    for (const line of rows) {
      const prior = old.find(x => x.type === line.type && x.label === line.label);
      if (prior) line.c = Math.min(line.items.length - 1, prior.c);
    }
    const selected = old[homePage.r];
    if (selected && selected.label) homePage.r = Math.max(1, rows.findIndex(x => x.label === selected.label));
    if (visible.length && old[2] && old[2].label === rows[2].label) {
      const prior = old[2].items[old[2].c];
      const index = visible.findIndex(x => same(x.ID, prior.data.ID));
      if (index >= 0) rows[2].c = index;
    }
    homePage.r = Math.min(homePage.r, rows.length - 1);
    // The selected card can be several screens into the rail after Back.
    const selectedTile = visible.length && rows[2].items[rows[2].c];
    if (selectedTile) top = selectedTile.data;
    homePage.hero = top && {name:top.name, image:picture(top),
      meta:selectedTile ? selectedTile.meta : episodeText(top)};
    homePage.rows = rows;
    // Up from a continue tile offers the matching details and episode list.
    let pendingImage;
    homePage.onMove = (tile, line) => {
      if (line !== rows[2] || !visible.length || !tile.data) return;
      top = tile.data;
      homePage.hero = {name:top.name, meta:tile.meta, image:picture(top)};
      const title = document.querySelector('.hero h1');
      title.textContent = top.name;
      title.classList.toggle('long', top.name.length > 24);
      document.querySelector('.hero .meta').textContent = tile.meta;
      clearTimeout(pendingImage);
      pendingImage = setTimeout(() => {
        if (UI.current() !== homePage || homePage.rows !== rows || Cinema.active()) return;
        const image = document.querySelector('.backdrop');
        if (image) UI.backdrop(image, picture(top));
      }, 300);
    };
  }
  function grid(rows, items, callback) {
    for (let i = 0; i < items.length; i += 5)
      rows.push(rail('', items.slice(i, i + 5), callback));
  }
  function section(page) {
    show(page, UI.current() === homePage ? 'push' : 'section');
  }
  function search() {
    const input = field('Anime adı yaz', 'search', () => submit(1));
    const base = [nav(1), input, actions([action('Ara', () => submit(1), 'search')])];
    const page = {kind:'search', title:'Ara', rows:base, r:1, quickPlay:play};
    let query = '';
    function submit(number) {
      if (number === 1) query = input.items[0].value.trim();
      if (!query) return UI.move(1);
      load(() => request('/page/search', {value:query, page:number}), result => {
        const rows = base.slice();
        const items = result.page.data || [];
        grid(rows, items.map(card), t => detail(t.data));
        const pager = [];
        if (number > 1) pager.push(action('Önceki Sayfa', () => submit(number - 1)));
        if (result.page.total_pages > number) pager.push(action('Sonraki Sayfa', () => submit(number + 1)));
        if (pager.length) rows.push(actions(pager));
        page.empty = items.length ? '' : 'Sonuç bulunamadı.';
        page.r = items.length ? 3 : 1;
        page.rows = rows;
        UI.draw();
      }, 'Aranıyor…');
    }
    section(page);
  }
  function list() {
    load(() => request('/page/watch-list'), result => {
      watchPage = {kind:'list', title:'Listem', quickPlay:play, r:1};
      updateList(result.data || []);
      section(watchPage);
    });
  }
  function updateList(data) {
    const rows = [nav(2)];
    grid(rows, data.map(card), t => detail(t.data));
    const old = watchPage.rows && watchPage.rows[watchPage.r];
    watchPage.r = Math.min(watchPage.r, rows.length - 1);
    const row = rows[watchPage.r];
    if (old && watchPage.r) row.c = Math.min(old.c, row.items.length - 1);
    watchPage.rows = rows;
    watchPage.data = data;
    watchPage.empty = data.length ? '' : 'Henüz listene bir anime eklemedin.';
  }
  function info(x) {
    if (previews.has(x)) return Promise.resolve(previews.get(x));
    if (details.has(x.ID)) return details.get(x.ID);
    const pending = fetchInfo(x, homePage);
    if (details.size >= 12) details.delete(details.keys().next().value);
    details.set(x.ID, pending);
    pending.catch(() => {
      if (details.get(x.ID) === pending) details.delete(x.ID);
    });
    return pending;
  }
  async function fetchInfo(x, page) {
    const [anime, state] = await Promise.all([
      request('/anime/get', {id:x.ID}),
      request('/anime/user-details', {id:x.ID}).catch(() => null)
    ]);
    if (page !== homePage) return null;
    const data = anime.data;
    const episodes = [];
    if (data.type === 'series') {
      const watched = new Set(((state && state.watched && state.watched.episodes) || [])
        .map(e => positionKey(data.ID, e.season, e.episode)));
      for (const s of data.seasons || []) {
        for (const e of s.episodes || []) episodes.push({
          season:s.number, episode:e.number, title:e.name, image:e.banner_link,
          watched:watched.has(positionKey(data.ID, s.number, e.number)),
          nextAt:typeof e.next_episode === 'string' && /^\d+:\d\d:\d\d$/.test(e.next_episode)
            ? e.next_episode.split(':').reduce((n, v) => n * 60 + Number(v), 0) : 0,
          revise:e.revise, duration:e.run_time || data.run_time, free:e.free
        });
      }
      episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);
    } else episodes.push({title:data.name, duration:data.run_time});
    const saved = state && state.keep_watching;
    if (saved) {
      for (const e of saved.episodes || [saved]) {
        const key = positionKey(data.ID, e.season, e.episode);
        if (!positions.has(key) && Number(e.time) > 0) positions.set(key, Number(e.time));
      }
    }
    return {data, episodes, state};
  }
  function preferred(info, x) {
    const find = target => target && info.episodes.find(e =>
      same(e.season, target.season) && same(e.episode, target.episode));
    const target = x.episode != null ? x : continuing.find(a => same(a.ID, x.ID));
    const selected = find(target);
    if (selected) return selected;
    // The home rail only lists the most recent titles. Older series still
    // have per-episode positions in the profile's anime details.
    const saved = info.state && info.state.keep_watching;
    const latest = saved && (saved.episodes || [saved]).reduce((last, e) =>
      e.time > 0 && (!last || Number(e.updated) > Number(last.updated)) ? e : last, null);
    return find(latest) || info.episodes[0];
  }
  function time(data, e) {
    const key = positionKey(data.ID, e.season, e.episode);
    if (positions.has(key)) return positions.get(key);
    const item = continuing.find(x => same(x.ID, data.ID) && positionKey(x.ID, x.season, x.episode) === key);
    return item ? item.time : 0;
  }
  function finished(data, e) {
    if (!e || e.episode == null) return false;
    if (e.watched) return true;
    const seconds = time(data, e);
    if (e.nextAt) return seconds >= e.nextAt;
    // The catalogue rounds runtimes to minutes. Prefer the actual duration
    // as soon as the TV has measured it.
    const length = e.seconds || e.duration * 60;
    const margin = e.seconds ? 1 : Math.min(30, length * .05);
    return length > 0 && seconds >= length - margin;
  }
  function continuation(result, current) {
    if (!finished(result.data, current)) return current;
    const next = result.episodes.slice(result.episodes.indexOf(current) + 1);
    return next.find(e => !finished(result.data, e)) ||
      result.episodes.find(e => !finished(result.data, e));
  }
  function resumeTime(data, episode) {
    return finished(data, episode) ? 0 : time(data, episode);
  }
  function choice(result, x) {
    const current = preferred(result, x);
    // A specific release card is an explicit choice. Only advance when
    // continuing a series, never when opening a numbered episode directly.
    const episode = x.episode == null || continuing.includes(x)
      ? continuation(result, current) : current;
    return {current, episode};
  }
  function detail(x) {
    load(() => info(x), result => {
      const {data, episodes, state} = result;
      const {current, episode} = choice(result, x);
      let selected = episode || current;
      let season = selected && selected.season;
      const page = {kind:'detail', r:0};
      function build() {
        const buttons = [];
        if (selected) {
          const label = finished(data, selected) ? 'Tekrar Oynat' : time(data, selected) > 0 ? 'Devam Et' : 'Oynat';
          buttons.push(action(label, () => open(result, selected), 'play'));
        }
        if (state) buttons.push(action(state.watch_list ? 'Listemden Çıkar' : 'Listeme Ekle', () => {
          load(() => request('/anime/watch-list', null, {id:data.ID, transaction:state.watch_list ? 'delete' : 'add'}), () => {
            state.watch_list = !state.watch_list;
            if (watchPage) {
              const items = watchPage.data.filter(x => !same(x.ID, data.ID));
              if (state.watch_list) items.unshift(data);
              updateList(items);
            }
            build();
            page.rows[0].c = selected ? 1 : 0;
            UI.draw();
            toast(state.watch_list ? 'Listene eklendi' : 'Listenden çıkarıldı');
          });
        }, state.watch_list ? 'check' : 'plus'));
        buttons.push(action('Geri', UI.back, 'back'));
        page.hero = {name:data.name, image:picture(data), summary:data.overview || data.overview_short,
          meta:[data.release_year, selected && episodeText(selected), data.quality].filter(Boolean).join('    ')};
        page.rows = [actions(buttons)];
        if (data.type !== 'series') return;
        const seasons = (data.seasons || []).filter(s => s.episodes && s.episodes.length);
        if (seasons.length > 1) {
          const tabs = seasons.map(s => ({label:s.number + '. Sezon', active:s.number === season, run:() => {
            season = s.number;
            selected = episodes.find(e => e.season === season);
            build();
            page.r = 2;
            UI.draw();
          }}));
          page.rows.push(actions(tabs, 'tabs', tabs.findIndex(t => t.active)));
        }
        const items = episodes.filter(e => e.season === season).map(e => ({
          label:e.episode + '. Bölüm', meta:e.title, image:e.image || picture(data), fallback:picture(data),
          progress:progress({time:time(data, e), run_time:e.duration}), data:e
        }));
        if (items.length) page.rows.push(rail('Bölümler', items, t => open(result, t.data), Math.max(0, items.findIndex(t => t.data === selected))));
        else page.empty = 'Henüz yayınlanmış bir bölüm yok.';
        const similar = collections.find(g => g.data.some(t => same(t.ID, data.ID)));
        if (similar && similar.data.length > 1) page.rows.push(row(similar.name, similar.data.filter(t => !same(t.ID, data.ID))));
      }
      page.refresh = episode => {
        if (time(data, episode) > 0) {
          selected = continuation(result, episode) || episode;
          season = selected.season;
        }
        build();
      };
      build();
      show(page);
    });
  }
  function play(x) {
    load(() => info(x), result => {
      const {current, episode} = choice(result, x);
      if (current && !episode) return toast('Yayınlanan son bölümü bitirdin.');
      open(result, episode);
    });
  }
  function open(info, e) {
    if (!e) return toast('Bu bölüm henüz yayınlanmadı.');
    if (e.revise) return toast('Bu bölüm şu an güncelleniyor.');
    if (!user.premium && !e.free) return toast('Bu içerik için Premium üyelik gerekiyor.');
    const {data, episodes} = info;
    const i = episodes.indexOf(e);
    const resume = resumeTime(data, e);
    const params = {
      u:user.ID, site:'main', lang:'tr', id:data.ID, plan:user.premium_plan && user.premium_plan.ID,
      skin:'art', session:storage.getItem('user_session'), profile:storage.getItem('user_profile')
    };
    if (e.episode != null) Object.assign(params, {season:e.season, episode:e.episode});
    if (resume >= 1 && Number.isFinite(Number(resume))) params.set_time = String(resume);
    Cinema.start({
      params, title:data.name + (episodeText(e) ? '   ·   ' + episodeText(e) : ''),
      previous:i > 0 ? () => open(info, episodes[i - 1]) : null,
      next:i + 1 < episodes.length ? () => open(info, episodes[i + 1]) : null,
      save(seconds, duration) {
        if (Number.isFinite(duration) && duration > 0) e.seconds = duration;
        positions.set(positionKey(data.ID, e.season, e.episode), seconds);
        continuing = continuing.filter(x => !same(x.ID, data.ID));
        const bookmark = {...data, episode:e.episode, season:e.season, time:seconds, run_time:duration / 60 || e.duration};
        if (e.episode != null) previews.set(bookmark, info);
        continuing.unshift(bookmark);
        request('/anime/keep-watching/save', null, {id:data.ID, season:e.season, episode:e.episode, time:seconds})
          .catch(() => toast('İzleme konumu sunucuya kaydedilemedi.'));
      },
      exit() {
        updateHome();
        const page = UI.current();
        if (page.refresh) {
          const r = page.r, c = page.rows[r].c;
          page.refresh(e);
          if (page.rows[r].type === 'actions') page.rows[r].c = Math.min(c, page.rows[r].items.length - 1);
        }
        UI.draw();
      }
    });
  }
  start();
})();
