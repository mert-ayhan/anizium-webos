const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const html = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8')
const launcher = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/__VERSION__/g, '1.1.4')
const polyfills = fs.readFileSync(path.join(__dirname, '../service/tv/polyfills.js'), 'utf8')

// The WebKit in webOS 1 and 2 reports typeof "object" for native constructors.
// Node cannot create such a constructor, so rewrite typeof for the bridge only.
const oldWebKit = code => code.replace(/typeof window\.PalmServiceBridge/g,
  '(window.PalmServiceBridge ? "object" : "undefined")')

// versions lists what the service reports on each start, last one repeated.
// An Error stands for a service that is just closing.
function bridge(calls, versions = ['1.1.4']) {
  const open = []
  return function () {
    open.push(this)
    this.call = (uri, body) => {
      calls.push(uri.replace('luna://co.anizium.tv.service/', ''))
      if (/quit$/.test(uri)) {
        // The bus tells every subscriber that the service went away.
        open.forEach(x => x.onservicecallback && x.onservicecallback(JSON.stringify({returnValue:false, errorText:'service down'})))
      } else if (this.onservicecallback) {
        const version = versions.length > 1 ? versions.shift() : versions[0]
        const reply = version instanceof Error ? {returnValue:false, errorText:version.message}
          : {returnValue:true, url:'http://127.0.0.1:18420', version}
        this.onservicecallback(JSON.stringify(reply))
        // The bus reports the lost subscription of a closing service as well.
        if (version instanceof Error) this.onservicecallback(JSON.stringify(reply))
      }
    }
  }
}

function launch(code, PalmServiceBridge) {
  const elements = {}, opened = []
  const window = {
    PalmServiceBridge, location:{replace:url => opened.push(url)},
    addEventListener:(name, fn) => fn()
  }
  const document = {
    getElementById:id => elements[id] = elements[id] || {style:{}, className:'', focus() {}, addEventListener() {}},
    addEventListener() {}
  }
  vm.runInNewContext(code, {window, document, navigator:{userAgent:'test'},
    // Only the short wait for the old service to leave. The long one is the time limit.
    setTimeout(fn, ms) { if (ms < 5000) fn() }, clearTimeout() {}})
  return {elements, opened}
}

test('the launcher opens the app on current and early WebKit TVs', () => {
  for (const code of [launcher, oldWebKit(launcher)]) {
    const calls = []
    assert.deepEqual(launch(code, bridge(calls)).opened, ['http://127.0.0.1:18420/'])
    assert.deepEqual(calls, ['start'])
  }
})

test('after an update the launcher replaces the old service that is still running', () => {
  // Releases up to 1.1.3 report no version.
  for (const old of [undefined, '1.1.9']) {
    const calls = []
    const {elements, opened} = launch(launcher, bridge(calls, [old, '1.1.4']))
    assert.deepEqual(calls, ['start', 'quit', 'start'])
    assert.deepEqual(opened, ['http://127.0.0.1:18420/'])
    assert.doesNotMatch(elements.errorBox.className, /visible/)
  }
})

test('a service that refuses to quit still opens the app', () => {
  const calls = []
  assert.deepEqual(launch(launcher, bridge(calls, [undefined])).opened, ['http://127.0.0.1:18420/'])
  assert.deepEqual(calls, ['start', 'quit', 'start'])
})

test('the launcher asks again when the old service is just closing', () => {
  const calls = []
  const {elements, opened} = launch(launcher, bridge(calls, [Error('Message not processed.'), undefined, Error('Message status unknown.'), '1.1.4']))
  assert.deepEqual(calls, ['start', 'start', 'quit', 'start', 'start'])
  assert.deepEqual(opened, ['http://127.0.0.1:18420/'])
  assert.doesNotMatch(elements.errorBox.className, /visible/)
})

test('a service that never starts is reported with its reason', () => {
  const calls = []
  const {elements, opened} = launch(launcher, bridge(calls, [Error('listen EACCES')]))
  assert.deepEqual(opened, [])
  assert.equal(calls.length, 6)
  assert.match(elements.errorDetail.textContent, /listen EACCES/)
})

test('the launcher still explains a missing bridge', () => {
  const {elements, opened} = launch(launcher)
  assert.deepEqual(opened, [])
  assert.match(elements.errorDetail.textContent, /köprüsü bulunamadı/)
})

test('the TV page holds the service subscription on early WebKit TVs', () => {
  const calls = []
  const window = {PalmServiceBridge:bridge(calls), TextEncoder}
  const Element = function () {}
  Element.prototype.remove = () => {}
  vm.runInNewContext(oldWebKit(polyfills), {
    window, Element, require() {}, setInterval() {},
    document:{createElement:() => ({classList:{toggle() {}, contains:() => false}})}
  })
  assert.deepEqual(calls, ['start'])
})
