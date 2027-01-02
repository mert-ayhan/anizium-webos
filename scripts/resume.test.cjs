const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../service/tv/player.js'), 'utf8')
const settle = () => new Promise(resolve => setImmediate(resolve))

// Run the TV controller with a synthetic video clock. A seek request and the
// time eventually reported by webOS are deliberately independent.
async function setup(position, {reply, head = 200, broken, readyState = 4} = {}) {
  const saves = [], seeks = [], lookups = [], intervals = [], timeouts = [], videos = [], toasts = [], notes = []
  const stored = {tv_server:'1'}
  const node = () => Object.defineProperty(Object.assign(new EventTarget(), {
    style:{}, parentNode:{}, hidden:true, children:[],
    classList:{add() {}, remove() {}, toggle() {}}, remove() {}, insertBefore() {}
  }), 'textContent', {get() { return this.text || '' }, set(text) { this.text = text; this.children = [] }})
  const elements = {cinema:node(), screen:node()}
  let seconds = 0, now = 1000
  const createVideo = () => {
    const video = Object.assign(node(), {
      readyState, duration:1440, muted:false, paused:true, load() {}, removeAttribute() {},
      play() { if (this.error) return Promise.reject(Error('unsupported')); this.paused = false }, pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
    })
    Object.defineProperty(video, 'currentTime', {get: () => seconds, set: time => { seeks.push(time) }})
    // A refused link fails before the page can play it.
    if (broken) Object.defineProperty(video, 'src', {get() { return this.link }, set(link) {
      this.link = link
      if (link === broken) Object.assign(this, {error:{code:4}, readyState:0, paused:true})
    }})
    videos.push(video)
    return video
  }
  const names = {ja:[1080, 720], tr:[1080]}
  const episode = {opening:{start:10, end:100}, subtitles:[], groups:Object.keys(names).map(group => ({
    group, name:group, items:names[group].map(quality => ({quality, url:'/tv/media/' + group + quality + '.mp4'}))
  }))}
  const ajax = async options => {
    if (options.url === '/tv/source') {
      const body = JSON.parse(options.data)
      lookups.push({server:body.params.server, set_time:body.params.set_time, avoid:body.avoid})
      return reply || episode
    }
    if (options.method === 'HEAD' && head !== 200) throw {status:head}
  }
  const buttons = []
  const document = Object.assign(new EventTarget(), {getElementById:id => elements[id], createElement:createVideo})
  const cinema = vm.runInNewContext(source + '\nCinema', {
    document, window:new EventTarget(), $:{ajax},
    localStorage:{getItem:key => key in stored ? stored[key] : null, setItem(key, value) { stored[key] = String(value) }},
    UI:{el:node, toast:text => toasts.push(text), button(parent, label) { const b = Object.assign(node(), {label}); parent.children.push(b); buttons.push(b); return b }},
    Thumbnails:{sync() {}}, Diagnostics:{note:(area, detail) => notes.push(area + ': ' + detail), show() {}, clear() {}},
    setInterval(fn, ms) { intervals.push({fn, ms}); return intervals.length },
    clearInterval(id) { if (id) intervals[id - 1].fn = () => {} }, Date:{now:() => now},
    setTimeout(fn, ms) { timeouts.push({fn, at:now + ms}); return timeouts.length },
    clearTimeout(id) { if (id) timeouts[id - 1].at = Infinity }
  })
  cinema.start({params:{set_time:position}, save:x => saves.push(x), exit() {}})
  await settle()
  return {
    saves, seeks, lookups, stored, videos, toasts, notes, video:() => videos[videos.length - 1], back:() => cinema.key(461, true),
    async poll() { intervals.filter(x => x.ms === 450).forEach(x => x.fn()); await settle(); await settle() },
    async press(label) { buttons.filter(b => b.label === label).pop().onclick(); await settle() },
    key:code => cinema.key(code),
    async wait(ms) {
      now += ms
      timeouts.filter(x => x.at <= now).forEach(x => { x.at = Infinity; x.fn() })
      await this.poll()
    },
    tick(time, event = 'timeupdate') {
      seconds = time
      this.video().dispatchEvent(new Event(event))
    }
  }
}

test('webOS MP4 waits for the saved time after an ignored seek and an earlier keyframe', async () => {
  const tv = await setup('720.5')
  tv.tick(0, 'playing')
  assert.deepEqual(tv.seeks, [])
  tv.tick(.11)
  assert.deepEqual(tv.seeks, [720.5])
  tv.tick(720.5)
  tv.tick(720.5, 'seeked')
  tv.tick(716.25, 'playing')
  assert.equal(tv.video().muted, true)
  tv.tick(720.4)
  assert.equal(tv.video().muted, false)
  tv.tick(725)
  tv.video().pause()
  assert.deepEqual(tv.saves, [725])
  tv.back()
  assert.deepEqual(tv.saves, [725])
  assert.deepEqual(tv.seeks, [720.5])
})

test('a failed start and Back during resume cannot overwrite the bookmark', async () => {
  const tv = await setup('420')
  tv.tick(0, 'playing')
  tv.tick(2)
  tv.video().error = {code:2}
  await tv.poll()
  assert.deepEqual(tv.lookups.map(x => [x.server, x.set_time]), [['1', '420'], ['2', '420']])
  assert.ok(tv.notes.some(x => /^oynatıcı 1: Video oynatılamadı\. mp4 1080p hata=2/.test(x)))
  tv.back()
  assert.deepEqual(tv.saves, [])
})

test('a new episode plays normally and a paused seek saves its final position', async () => {
  const tv = await setup()
  tv.tick(0, 'playing')
  tv.tick(14)
  tv.video().pause()
  tv.tick(42, 'seeked')
  tv.back()
  assert.equal(tv.video().muted, false)
  assert.deepEqual(tv.seeks, [])
  assert.deepEqual(tv.saves, [14, 42])
})

test('a new quality continues from the same second and saves nothing on the way', async () => {
  const tv = await setup()
  tv.tick(0, 'playing')
  tv.tick(300.5)
  tv.key(40)
  await tv.press('Kalite')
  await tv.press('720p')
  assert.equal(tv.videos.length, 2)
  assert.equal(tv.video().src, '/tv/media/ja720.mp4')
  assert.equal(tv.video().muted, true)
  tv.tick(0, 'playing')
  tv.tick(.2)
  assert.deepEqual(tv.seeks, [300.5])
  tv.tick(300.4)
  assert.equal(tv.video().muted, false)
  assert.deepEqual(tv.saves, [])
  tv.tick(310)
  tv.back()
  assert.deepEqual(tv.saves, [310])
  assert.equal(tv.stored.art_quality, '720')
})

test('a stream that breaks is refreshed twice at its position, then the viewer decides', async () => {
  const tv = await setup()
  for (const at of [200, 205]) {
    tv.tick(0, 'playing')
    tv.tick(at)
    tv.tick(at)
    tv.video().error = {code:2}
    await tv.poll()
    tv.tick(at, 'playing')
  }
  assert.deepEqual(tv.lookups.slice(1).map(x => [x.server, x.set_time, x.avoid]),
    [['1', '200', '/tv/media/ja1080.mp4'], ['1', '205', '/tv/media/ja1080.mp4']])
  tv.tick(210)
  tv.video().error = {code:2}
  await tv.poll()
  assert.equal(tv.lookups.length, 3)
})

test('a broken link after a quality change is replaced without asking the viewer to press OK', async () => {
  const tv = await setup(undefined, {head:403, broken:'/tv/media/ja720.mp4'})
  tv.tick(0, 'playing')
  tv.tick(300.5)
  tv.key(40)
  await tv.press('Kalite')
  await tv.press('720p')
  await tv.poll()
  assert.deepEqual(tv.toasts, [])
  assert.deepEqual(tv.lookups.map(x => [x.server, x.set_time, x.avoid]),
    [['1', undefined, undefined], ['1', '300.5', '/tv/media/ja720.mp4']])
})

test('a slow start on webOS 2 gets the full time limit, then names the connection', async () => {
  const tv = await setup(undefined, {head:504, readyState:0})
  // Its WebKit reports waiting as soon as loading begins.
  tv.video().dispatchEvent(new Event('waiting'))
  await tv.wait(20000)
  assert.equal(tv.videos.length, 1)
  await tv.wait(6000)
  assert.deepEqual(tv.lookups.map(x => x.server), ['1', '2'])
  assert.match(tv.notes[0], /^bağlantı: HTTP 504/)
  assert.match(tv.notes[1], /^oynatıcı 1: Video zamanında yüklenemedi\./)
})

test('a video that starts while its link is being checked keeps playing', async () => {
  const tv = await setup(undefined, {readyState:0})
  const checked = tv.wait(26000)
  tv.tick(0, 'playing')
  await checked
  assert.equal(tv.videos.length, 1)
  assert.deepEqual(tv.notes, [])
})

test('a stall after playback has begun still refreshes the stream', async () => {
  const tv = await setup()
  tv.tick(0, 'playing')
  tv.tick(200)
  tv.video().dispatchEvent(new Event('waiting'))
  await tv.wait(17000)
  assert.deepEqual(tv.lookups.map(x => [x.server, x.set_time]), [['1', undefined], ['1', '200']])
})

test('a failed link outside the relay names its host', async () => {
  const link = 'https://v.example.org/gizli.mp4'
  const tv = await setup('0', {head:0, broken:link, reply:{opening:null, subtitles:[],
    groups:[{group:'ja', name:'ja', items:[{quality:1080, url:link}]}]}})
  await tv.poll()
  assert.equal(tv.notes[0], 'bağlantı: HTTP 0 röle dışı v.example.org')
})
