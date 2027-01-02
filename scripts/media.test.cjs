const {test} = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const https = require('node:https')
const {PassThrough, Readable} = require('node:stream')
const dns = require('node:dns')
const EventEmitter = require('node:events')
const media = require('../service/media')

// Use a local server and simulated CDN responses. Never load a real episode.
async function setup(t, respond) {
  const server = http.createServer((req, res) => media(req, res, req.url))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  t.mock.method(https, 'request', (options, callback) => {
    const req = new PassThrough()
    req.abort = () => req.destroy()
    req.setTimeout = () => {}
    req.on('finish', () => {
      const [statusCode, text, headers = {}] = respond(options)
      callback(Object.assign(Readable.from([Buffer.from(text)]), {statusCode, headers}))
    })
    return req
  })
  function send(path, method = 'GET', body, extra = {}) {
    const headers = {host:'127.0.0.1:18420', origin:'http://127.0.0.1:18420',
      'content-type':'application/json', ...extra}
    return new Promise((resolve, reject) => {
      const req = http.request({host:'127.0.0.1', port:server.address().port, method, headers, path}, res => {
        let text = ''
        res.on('data', data => { text += data })
        res.on('end', () => resolve({status:res.statusCode, headers:res.headers, text}))
      })
      req.on('error', reject)
      req.end(body)
    })
  }
  const register = media.register
  return {send, register}
}

test('MP4 forwards range and embed origin only, discards previous and closed playback', async t => {
  const {send, register} = await setup(t, options => {
    assert.equal(options.hostname, 'p.aniziumserver.site')
    assert.equal(options.path, '/episode.mp4?example=1')
    assert.deepEqual(options.headers, {Referer:'https://x.anizium.co/', Range:'bytes=5-7'})
    return [206, 'abc', {'content-range':'bytes 5-7/20', 'set-cookie':'ignored'}]
  })
  const links = ['https://p.aniziumserver.site/episode.mp4?example=1']
  const [first] = register(links)
  const [current] = register(links)
  assert.match(current, /^\/tv\/media\/[a-f0-9]{32}\/0\.mp4$/)
  assert.equal((await send(first)).status, 404)
  await send(first, 'DELETE')
  const res = await send(current, 'GET', null, {Range:'bytes=5-7', Cookie:'local=only'})
  assert.equal(res.status, 206)
  assert.equal(res.text, 'abc')
  assert.equal(res.headers['content-range'], 'bytes 5-7/20')
  assert.equal(res.headers['set-cookie'], undefined)
  assert.equal((await send(current, 'DELETE')).status, 204)
  assert.equal((await send(current)).status, 404)
})

test('HLS maps playlist-relative segments and preserves their query strings', async t => {
  const {send, register} = await setup(t, options => {
    if (options.path === '/ep/main.m3u8') return [200, '#EXTM3U\n#EXT-X-VERSION:6\n#EXTINF:4,\nclip.png?q=2\n#EXT-X-ENDLIST\n']
    assert.equal(options.path, '/ep/clip.png?q=2')
    return [200, 'data']
  })
  const [path] = register(['https://p.aniziumserver.sbs/ep/main.m3u8'])
  const list = await send(path)
  // The webOS 2 player refuses a higher version without reading the list.
  assert.equal(list.text, '#EXTM3U\n#EXT-X-VERSION:3\n#EXTINF:4,\n' + path + '/0.ts\n#EXT-X-ENDLIST\n')
  const part = await send(path + '/0.ts')
  assert.equal(part.text, 'data')
  assert.equal(part.headers['content-type'], 'video/mp2t')
})

test('only relays Anizium media and segments from the same host', async t => {
  const {send, register} = await setup(t, () => [200, '#EXTM3U\nhttps://example.org/other.ts\n'])
  const links = ['https://p.aniziumserver.site/file.m3u8']
  for (const link of ['https://example.org/file.mp4', 'http://p.aniziumserver.site/file.mp4',
    'https://p.aniziumserver.site@example.org/file.mp4', 'https://p.aniziumserver.site\\@example.org/file.mp4',
    'https://p.aniziumserver.site.example.org/file.mp4', 'https://p.aniziumserver.site/page.html',
    'https://u.aniziumserver.sbs.example.org/file.mp4', 'https://example-aniziumserver.site/file.mp4']) {
    assert.deepEqual(register([link]), [null])
  }
  // Episodes with a 4K version come from other hosts, for every quality.
  for (const host of ['p2.aniziumserver.site', 'p2.aniziumserver.sbs', 'u.aniziumserver.site', 'u.aniziumserver.sbs']) {
    for (const type of ['mp4', 'm3u8']) assert.match(register(['https://' + host + '/file.' + type])[0], /^\/tv\/media\//)
  }
  const [path] = register(links)
  assert.equal((await send(path)).status, 502)
  assert.equal((await send(path + '/0.ts')).status, 404)
})

test('refuses playlists with features the relay does not map', async t => {
  let extra
  const {send, register} = await setup(t, () => [200, '#EXTM3U\n' + extra + '\n#EXTINF:4,\nclip.ts\n'])
  const [path] = register(['https://p.aniziumserver.site/file.m3u8'])
  for (extra of ['#EXT-X-MAP:URI="init.mp4"', '#EXT-X-KEY:METHOD=AES-128,URI="key"', '#EXT-X-STREAM-INF:BANDWIDTH=1', '#EXT-X-BYTERANGE:9@0']) {
    assert.equal((await send(path)).status, 502)
  }
})

test('preserves HTTP denials without forwarding a provider error page', async t => {
  const {send, register} = await setup(t, () => [403, 'error page'])
  const [path] = register(['https://p.aniziumserver.site/file.m3u8'])
  const result = await send(path)
  assert.equal(result.status, 403)
  assert.equal(result.text, '')
})

test('a refresh keeps only the source being replaced available', async t => {
  const {send} = await setup(t, () => [200, 'abc'])
  const post = (name, keep) => media.register(['https://p.aniziumserver.site/' + name + '.mp4'], keep)[0]
  const first = post('first')
  const second = post('second', first)
  assert.equal((await send(first)).status, 200)
  const third = post('third', second)
  assert.equal((await send(first)).status, 404)
  assert.equal((await send(second)).status, 200)
  await send(third, 'DELETE')
  assert.equal((await send(second)).status, 404)
})

// Play back how far a connection gets before the server goes silent.
async function silent(t, {address, tcp, tls, error}) {
  const {send, register} = await setup(t, () => [200, ''])
  t.mock.timers.enable({apis:['setTimeout', 'Date']})
  t.mock.method(dns, 'lookup', (host, done) => { if (address) done(null, address, 4) })
  t.mock.method(https, 'request', options => {
    assert.equal(options.agent, false)
    const req = Object.assign(new EventEmitter(), {abort() {}, setTimeout() {}, end() {
      const socket = Object.assign(new EventEmitter(), {remoteAddress:address})
      req.emit('socket', socket)
      if (tcp) socket.emit('connect')
      if (tls) socket.emit('secureConnect')
      if (error) req.emit('error', Object.assign(Error(error), {code:error}))
      else setImmediate(() => t.mock.timers.tick(5000))
    }})
    return req
  })
  const res = await send(register(['https://p.aniziumserver.site/gizli.mp4?token=gizli'])[0], 'HEAD')
  return [res.status, res.headers['x-tv-error']]
}

test('a link check names the step that a silent connection reached', async t => {
  const host = 'p.aniziumserver.site'
  for (const [reached, status, reason] of [
    [{}, 504, host + ' DNS yok'],
    [{address:'192.0.2.1'}, 504, host + ' DNS 192.0.2.1 TCP yok'],
    [{address:'192.0.2.1', tcp:true}, 504, host + ' DNS 192.0.2.1 TCP 0ms TLS yok'],
    [{address:'192.0.2.1', tcp:true, tls:true}, 504, host + ' DNS 192.0.2.1 TCP 0ms TLS 0ms cevap yok'],
    [{address:'192.0.2.1', tcp:true, error:'ECONNRESET'}, 502, host + ' DNS 192.0.2.1 TCP 0ms TLS yok ECONNRESET']
  ]) await t.test(reason, async t => assert.deepEqual(await silent(t, reached), [status, reason]))
})
