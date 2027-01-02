const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const source = fs.readFileSync(path.join(__dirname, '../service/tv/thumbnails.js'), 'utf8')

const assets = 'https://x.anizium.co/assets/'
const resized = (name, size = 'width=352,height=198,fit=cover') =>
  'https://x.anizium.co/cdn-cgi/image/' + size + ',format=baseline-jpeg/assets/' + name
const webkit = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/538.2 (KHTML, like Gecko) WebAppManager Safari/538.2'
const chrome = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/53.0.2785.34 Safari/537.36'

// answer(url) is true, false or undefined for a request that never ends.
function setup(answer, {worker, userAgent = worker ? chrome : webkit} = {}) {
  const requests = [], posted = [], timers = [], canvases = []
  let background
  let active = 0, most = 0
  class Image {
    set src(url) {
      if (this.busy) active--
      this.url = url
      this.busy = true
      most = Math.max(most, ++active)
      requests.push(url)
      const result = answer(url)
      if (result === undefined) return
      setImmediate(() => {
        if (this.url !== url) return
        this.busy = false
        active--
        const fn = result ? this.onload : this.onerror
        if (fn) fn()
      })
    }
    get src() { return this.url }
  }
  const document = {
    createElement() {
      const canvas = {drawn:[], getContext:() => ({drawImage:picture => canvas.drawn.push(picture.url || picture.drawn[0])})}
      return canvas
    },
    contains:() => true, querySelector:() => null, querySelectorAll:() => canvases
  }
  const window = worker ? {createImageBitmap() {}, AbortController} : {}
  const thumbnails = vm.runInNewContext(source + '\nThumbnails', {
    window, document, Image, navigator:{userAgent}, Worker:class { constructor() { background = this } postMessage(x) { posted.push(x.url) } },
    setTimeout(fn, ms) { const timer = {fn, ms}; timers.push(timer); return timer },
    clearTimeout(timer) { const i = timers.indexOf(timer); if (i >= 0) timers.splice(i, 1) }
  })
  return {
    thumbnails, requests, posted, most:() => most, reply:data => background.onmessage({data}),
    add(image, fallback) {
      let node
      thumbnails.add({appendChild:x => { node = x }}, {image, fallback})
      canvases.push(node)
      return node
    },
    async settle() { for (let i = 0; i < 60; i++) await new Promise(setImmediate) },
    expire() { timers.splice(0).forEach(t => t.fn()) }
  }
}

test('webOS 1 and 2 ask for small JPEGs, as they cannot open WebP', async () => {
  const tv = setup(url => !/\.webp$/.test(url) || /format=baseline-jpeg/.test(url))
  const banner = tv.add(assets + 'anime-banner/a b_1.webp')
  // Episode pictures come from elsewhere as small JPEGs already.
  const episode = tv.add('https://wsrv.nl/?url=https://image.tmdb.org/t/p/w500/e.jpg')
  tv.thumbnails.sync()
  await tv.settle()
  assert.deepEqual(banner.drawn, [resized('anime-banner/a b_1.webp')])
  assert.deepEqual(episode.drawn, ['https://wsrv.nl/?url=https://image.tmdb.org/t/p/w500/e.jpg'])
  assert.equal(tv.requests.length, 2)
})

test('a picture that was shown before is drawn at once', async () => {
  const tv = setup(() => true)
  tv.add(assets + 'a.webp')
  tv.thumbnails.sync()
  await tv.settle()
  assert.deepEqual(tv.add(assets + 'a.webp').drawn, [resized('a.webp')])
  assert.equal(tv.requests.length, 1)
})

test('without the small picture the original is used, then the poster', async () => {
  const tv = setup(url => url === resized('poster.webp') || url === assets + 'jpeg.webp')
  const original = tv.add(assets + 'jpeg.webp', assets + 'poster.webp')
  const missing = tv.add(assets + 'missing.webp', assets + 'poster.webp')
  tv.thumbnails.sync()
  await tv.settle()
  assert.deepEqual(original.drawn, [assets + 'jpeg.webp'])
  assert.deepEqual(missing.drawn, [resized('poster.webp')])
})

test('pictures that never answer do not hold up the others', async () => {
  const tv = setup(url => /stuck/.test(url) ? undefined : true)
  for (let i = 0; i < 3; i++) tv.add(assets + 'stuck' + i + '.webp')
  const waiting = tv.add(assets + 'fine.webp')
  tv.thumbnails.sync()
  for (let i = 0; i < 2; i++) { await tv.settle(); tv.expire() }
  await tv.settle()
  assert.deepEqual(waiting.drawn, [resized('fine.webp')])
})

test('webOS 3 and 4 load originals one at a time', async () => {
  const tv = setup(() => true, {userAgent:chrome})
  const nodes = [0, 1, 2].map(i => tv.add(assets + i + '.webp'))
  tv.thumbnails.sync()
  await tv.settle()
  assert.deepEqual(nodes.map(n => n.drawn), [0, 1, 2].map(i => [assets + i + '.webp']))
  assert.equal(tv.most(), 1)
})

test('the large picture is converted too, and only the latest one is shown', async () => {
  const tv = setup(url => /cdn-cgi/.test(url))
  const node = {style:{}}
  tv.thumbnails.background(node, assets + 'first.webp', 1280)
  tv.thumbnails.background(node, assets + 'second.webp', 1280)
  await tv.settle()
  assert.equal(node.style.backgroundImage, 'url("' + resized('second.webp', 'width=1280,fit=scale-down') + '")')
  tv.thumbnails.background(node, null, 1280)
  assert.equal(node.style.backgroundImage, '')
})

test('webOS 5 and later keep loading originals in the worker', () => {
  const tv = setup(() => true, {worker:true})
  const node = {style:{}}
  tv.add(assets + 'a.webp')
  tv.thumbnails.sync()
  tv.thumbnails.background(node, assets + 'a.webp', 1280)
  assert.deepEqual(tv.posted, [assets + 'a.webp'])
  assert.equal(node.style.backgroundImage, 'url("' + assets + 'a.webp")')
  assert.deepEqual(tv.requests, [])
})

test('webOS 5 and later draw and keep what the worker sends, and retry what it could not open', async () => {
  const tv = setup(url => url === assets + 'poster.webp', {worker:true})
  const sent = tv.add(assets + 'a.webp'), failed = tv.add(assets + 'b.webp', assets + 'poster.webp')
  tv.thumbnails.sync()
  let closed = 0
  tv.reply({url:assets + 'a.webp', bitmap:{url:'bitmap', close() { closed++ }}})
  tv.reply({url:assets + 'b.webp'})
  await tv.settle()
  assert.deepEqual(sent.drawn, ['bitmap'])
  assert.deepEqual(failed.drawn, [assets + 'poster.webp'])
  assert.deepEqual(tv.add(assets + 'a.webp').drawn, ['bitmap'])
  for (let i = 0; i < 48; i++) tv.reply({url:assets + 'more' + i + '.webp', bitmap:{close() {}}})
  assert.equal(closed, 1)
})
