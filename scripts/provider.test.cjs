const {test} = require('node:test')
const assert = require('node:assert/strict')
const https = require('node:https')
const {PassThrough, Readable} = require('node:stream')
const {promisify} = require('node:util')
const provider = promisify(require('../service/provider'))

// Synthetic replies. The provider's scripts are never downloaded here.
function replies(t, ...list) {
  const paths = []
  t.mock.method(https, 'request', (options, callback) => {
    paths.push(options.hostname + options.path)
    const reply = list.shift()
    const request = Object.assign(new PassThrough(), {setTimeout() {}, abort() {}})
    setImmediate(() => reply instanceof Error ? request.emit('error', reply)
      : callback(Object.assign(Readable.from([Buffer.from(reply)]), {statusCode:200})))
    return request
  })
  return paths
}

test('a dropped connection at startup is retried once, unknown code is still rejected', async t => {
  const paths = replies(t, Error('ECONNRESET'), 'alert(1)')
  const results = await Promise.allSettled([provider(), provider()])
  for (const result of results) assert.match(result.reason.message, /Missing provider client function/)
  assert.deepEqual(paths, ['anizium.co/klausBundle.js', 'anizium.co/klausBundle.js'])
})

test('an offline TV stops after the retry and can try again later', async t => {
  const paths = replies(t, Error('offline'), Error('offline'), 'alert(1)')
  await assert.rejects(provider(), /offline/)
  assert.equal(paths.length, 2)
  await assert.rejects(provider(), /Missing provider client function/)
  assert.equal(paths.length, 3)
})
