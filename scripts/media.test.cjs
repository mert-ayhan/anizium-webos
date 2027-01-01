const {test} = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const https = require('node:https')
const {PassThrough, Readable} = require('node:stream')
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
  const register = (links, headers) => send('/tv/media', 'POST',
    JSON.stringify({embed:'https://x.anizium.co', links}), headers)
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
  const [first] = JSON.parse((await register(links)).text)
  const [current] = JSON.parse((await register(links)).text)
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
    if (options.path === '/ep/main.m3u8') return [200, '#EXTM3U\n#EXTINF:4,\nclip.png?q=2\n#EXT-X-ENDLIST\n']
    assert.equal(options.path, '/ep/clip.png?q=2')
    return [200, 'data']
  })
  const [path] = JSON.parse((await register(['https://p.aniziumserver.sbs/ep/main.m3u8'])).text)
  const list = await send(path)
  assert.equal(list.text, '#EXTM3U\n#EXTINF:4,\n' + path + '/0.ts\n#EXT-X-ENDLIST\n')
  const part = await send(path + '/0.ts')
  assert.equal(part.text, 'data')
  assert.equal(part.headers['content-type'], 'video/mp2t')
})

test('only accepts local registration, allowed media origins and same-origin segments', async t => {
  const {send, register} = await setup(t, () => [200, '#EXTM3U\nhttps://example.org/other.ts\n'])
  const links = ['https://p.aniziumserver.site/file.m3u8']
  assert.equal((await register(links, {origin:'https://example.org'})).status, 403)
  assert.equal((await register(['https://example.org/file.mp4'])).status, 400)
  const [path] = JSON.parse((await register(links)).text)
  assert.equal((await send(path)).status, 502)
  assert.equal((await send(path + '/0.ts')).status, 404)
})

test('preserves HTTP denials without forwarding a provider error page', async t => {
  const {send, register} = await setup(t, () => [403, 'error page'])
  const [path] = JSON.parse((await register(['https://p.aniziumserver.site/file.m3u8'])).text)
  const result = await send(path)
  assert.equal(result.status, 403)
  assert.equal(result.text, '')
})

test('a refresh keeps only the source being replaced available', async t => {
  const {send} = await setup(t, () => [200, 'abc'])
  const post = async (name, keep) => JSON.parse((await send('/tv/media', 'POST', JSON.stringify({
    embed:'https://x.anizium.co', links:['https://p.aniziumserver.site/' + name + '.mp4'], keep
  }))).text)[0]
  const first = await post('first')
  const second = await post('second', first)
  assert.equal((await send(first)).status, 200)
  const third = await post('third', second)
  assert.equal((await send(first)).status, 404)
  assert.equal((await send(second)).status, 200)
  await send(third, 'DELETE')
  assert.equal((await send(second)).status, 404)
})
