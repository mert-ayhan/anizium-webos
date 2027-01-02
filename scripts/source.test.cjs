const {test} = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const https = require('node:https')
const {PassThrough, Readable} = require('node:stream')
const source = require('../service/source')
const media = require('../service/media')
const api = require('../service/api')

// A synthetic embed page in the same shape as Anizium's.
function page(data, key = 'k3y') {
  const hex = Buffer.from(JSON.stringify(data)).map((byte, i) => byte ^ key.charCodeAt(i % key.length)).toString('hex')
  return '<html><head><link rel="icon" type="image/png" href="/a.png" e="' + key + '"></head><body><script>_ = "' +
    hex + '";</script></body></html>'
}
const token = {TOKEN:'short-lived ş', API_HOST:'https://api.anizium.co'}
const params = {u:'7', site:'main', lang:'tr', id:'42', plan:'3', skin:'art', session:'S', profile:'P',
  season:1, episode:2, server:'1', set_time:'90'}
const episode = host => ({success:true,
  groups:[{group:'ja', name:'Japonca', type:'mp4', items:[
    {quality:'1080', link:'https://' + host + '/a.mp4?t=1'}, {quality:720, link:'http://' + host + '/b.mp4'}
  ]}],
  subtitles:[{group:'tr', name:'Türkçe', link:'https://x.anizium.co/sub/1?v=2'}],
  content:{opening:{start:'00:01:05', end:'00:02:35'}}})

async function setup(t, handler, respond) {
  const requests = []
  const server = http.createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  t.mock.method(https, 'request', (options, callback) => {
    requests.push(options)
    const request = Object.assign(new PassThrough(), {setTimeout() {}, abort() {}})
    let body = ''
    request.on('data', chunk => { body += chunk })
    request.on('end', () => {
      options.body = body
      const [statusCode, text] = respond(options, requests.length)
      callback(Object.assign(Readable.from([Buffer.from(text)]), {statusCode, headers:{'content-type':'application/json'}}))
    })
    return request
  })
  const send = (path, body, headers = {}, method = 'POST') => new Promise((resolve, reject) => {
    const req = http.request({host:'127.0.0.1', port:server.address().port, method, path, headers:{
      host:'127.0.0.1:18420', origin:'http://127.0.0.1:18420', 'content-type':'application/json', ...headers
    }}, res => {
      let text = ''
      res.on('data', data => { text += data })
      res.on('end', () => resolve({status:res.statusCode, text}))
    })
    req.on('error', reject)
    req.end(body)
  })
  return {requests, send}
}

test('asks the embed and then the API, and returns only local media paths', async t => {
  const {requests, send} = await setup(t, source, ({hostname}) =>
    hostname === 'x.anizium.co' ? [200, page(token)] : [200, JSON.stringify(episode('p.aniziumserver.site'))])
  const result = JSON.parse((await send('/tv/source', JSON.stringify({params}))).text)
  assert.match(requests[0].path, /^\/embed\?u=7&site=main&lang=tr&id=42&plan=3&skin=art&session=S&profile=P&season=1&episode=2&server=1$/)
  assert.match(requests[1].path, /^\/anime\/source\?id=42&site=main&plan=3&server=1&season=1&episode=2&_=\d+$/)
  assert.equal(requests[1].headers['Cf-Control'], token.TOKEN)
  assert.equal(requests[1].headers['user-session'], 'S')
  assert.deepEqual(result.opening, {start:65, end:155})
  assert.equal(result.groups[0].items.length, 1)
  assert.equal(result.groups[0].items[0].quality, 1080)
  assert.match(result.groups[0].items[0].url, /^\/tv\/media\/[a-f0-9]{32}\/0\.mp4$/)
  assert.equal(media.original(result.subtitles[0].url), 'https://x.anizium.co/sub/1?v=2&type=json')
})

test('a stalled host is avoided and its source stays available', async t => {
  let host = 'p.aniziumserver.site'
  const {requests, send} = await setup(t, source, ({hostname}) =>
    hostname === 'x.anizium.co' ? [200, page(token)] : [200, JSON.stringify(episode(host))])
  const first = JSON.parse((await send('/tv/source', JSON.stringify({params}))).text).groups[0].items[0].url
  host = 'p.aniziumserver.sbs'
  const second = JSON.parse((await send('/tv/source', JSON.stringify({params, avoid:first}))).text).groups[0].items[0].url
  assert.match(requests[3].path, /&refresh=1&avoid=p\.aniziumserver\.site&/)
  assert.match(media.original(first), /aniziumserver\.site/)
  assert.match(media.original(second), /aniziumserver\.sbs/)
})

test("shows Anizium's own refusal and rejects unknown pages and callers", async t => {
  const replies = [[200, page(token)], [401, '{"isError":true,"msg":"Oturum mevcut değil."}'],
    [200, '{"isError":true,"msg":"Video açılamaz."}'], [200, '<html>new layout</html>'],
    [200, page({...token, API_HOST:'https://example.org'})]]
  const {requests, send} = await setup(t, source, () => replies.shift())
  const ask = async () => JSON.parse((await send('/tv/source', JSON.stringify({params}))).text)
  assert.deepEqual(await ask(), {error:'Oturum mevcut değil.'})
  assert.deepEqual(await ask(), {error:'Video açılamaz.'})
  assert.deepEqual(await ask(), {error:'Oynatıcı başlatılamadı.', detail:'embed: Embed page changed'})
  assert.deepEqual(await ask(), {error:'Oynatıcı başlatılamadı.', detail:'embed: Embed page changed'})
  assert.equal(requests.length, 5)
  assert.equal((await send('/tv/source', '{}', {origin:'https://example.org'})).status, 403)
  assert.equal((await send('/tv/source', 'x')).status, 400)
  assert.equal(requests.length, 5)
})

test('the API relay forwards only the client headers to Anizium', async t => {
  const {requests, send} = await setup(t, (req, res) => api(req, res, req.url), ({body}) => [200, body || '{}'])
  const reply = await send('/user/get?x=1', '{"d":"ş"}', {'user-session':'S', cookie:'local=1'})
  assert.equal(reply.text, '{"d":"ş"}')
  assert.equal(requests[0].hostname, 'api.anizium.co')
  assert.equal(requests[0].path, '/user/get?x=1')
  assert.equal(requests[0].headers['user-session'], 'S')
  assert.equal(requests[0].headers['content-length'], 10)
  assert.equal(requests[0].headers.cookie, undefined)
  assert.equal((await send('/user/get', '{}', {origin:'https://example.org'})).status, 403)
  assert.equal(requests.length, 1)
})
