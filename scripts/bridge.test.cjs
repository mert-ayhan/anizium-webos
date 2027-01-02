const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const html = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8')
const launcher = html.match(/<script>([\s\S]*?)<\/script>/)[1]
const polyfills = fs.readFileSync(path.join(__dirname, '../service/tv/polyfills.js'), 'utf8')

// The WebKit in webOS 1 and 2 reports typeof "object" for native constructors.
// Node cannot create such a constructor, so rewrite typeof for the bridge only.
const oldWebKit = code => code.replace(/typeof window\.PalmServiceBridge/g,
  '(window.PalmServiceBridge ? "object" : "undefined")')

function bridge(calls) {
  return function () {
    this.call = (uri, body) => {
      calls.push(uri)
      if (this.onservicecallback) this.onservicecallback(JSON.stringify({returnValue:true, url:'http://127.0.0.1:18420'}))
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
  vm.runInNewContext(code, {window, document, navigator:{userAgent:'test'}, setTimeout() {}, clearTimeout() {}})
  return {elements, opened}
}

test('the launcher opens the app on current and early WebKit TVs', () => {
  for (const code of [launcher, oldWebKit(launcher)]) {
    const calls = []
    assert.deepEqual(launch(code, bridge(calls)).opened, ['http://127.0.0.1:18420/'])
    assert.deepEqual(calls, ['luna://co.anizium.tv.service/start'])
  }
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
  assert.deepEqual(calls, ['luna://co.anizium.tv.service/start'])
})
