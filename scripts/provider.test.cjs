const {test} = require('node:test')
const assert = require('node:assert/strict')
const https = require('node:https')
const {EventEmitter} = require('node:events')
const {Readable} = require('node:stream')
const provider = require('../service/provider')

// Synthetic replies. The provider's scripts are never downloaded here.
function replies(t, ...list) {
  const urls = []
  t.mock.method(https, 'get', (url, callback) => {
    urls.push(url)
    const request = Object.assign(new EventEmitter(), {setTimeout() {}, destroy() {}})
    const reply = list.shift()
    setImmediate(() => reply instanceof Error ? request.emit('error', reply)
      : callback(Object.assign(Readable.from([Buffer.from(reply)]), {statusCode:200})))
    return request
  })
  return urls
}

test('a dropped connection at startup is retried once, unknown code is still rejected', async t => {
  const urls = replies(t, Error('ECONNRESET'), 'alert(1)')
  await assert.rejects(provider('client'), /Missing provider client function/)
  assert.equal(urls.length, 2)
})

test('an offline TV stops after the retry and can try again later', async t => {
  const urls = replies(t, Error('offline'), Error('offline'), 'alert(1)')
  await assert.rejects(provider('embed'), /offline/)
  assert.equal(urls.length, 2)
  await assert.rejects(provider('embed'), /script changed/)
  assert.equal(urls.length, 3)
})
