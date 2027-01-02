const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const source = fs.readFileSync(path.join(__dirname, '../service/tv/diagnostics.js'), 'utf8')

function setup({fetch, started} = {}) {
  const boxes = []
  let failed, expire
  const window = {fetch}
  const document = {
    body:{appendChild:node => boxes.push(node)}, createElement:() => ({style:{}}),
    getElementById:() => ({firstChild:started ? {} : null})
  }
  const $ = () => ({ajaxError:fn => { failed = fn }})
  $.Deferred = {}
  vm.runInNewContext(source, {window, document, navigator:{userAgent:'Web0S'},
    location:{origin:'http://127.0.0.1:18420'}, setTimeout(fn, ms) { expire = {fn, ms} }, clearTimeout() {}})
  window.Diagnostics.watch($)
  return {window, d:window.Diagnostics, $, expire:() => expire, text:() => boxes[0] && boxes[0].style.display === 'block' ? boxes[0].textContent : '',
    request(url, xhr, thrown) { failed({}, {getResponseHeader:() => null, ...xhr}, {url, type:'GET'}, thrown) }}
}

test('the box names the failed request and its cause without private values', () => {
  const tv = setup()
  tv.request('http://127.0.0.1:18420/tv/api/page/search?value=gizli', {status:502, statusText:'error', getResponseHeader:() => 'CERT_HAS_EXPIRED'})
  tv.request('/tv/media/0123abcd/4.json?token=gizli', {status:504, statusText:'error'})
  tv.d.note('ekran', Error('https://p.aniziumserver.site/gizli/a.mp4?token=gizli failed'))
  assert.equal(tv.text(), '')
  tv.d.show()
  assert.match(tv.text(), /istek: \/page\/search HTTP 502 CERT_HAS_EXPIRED/)
  assert.match(tv.text(), /istek: altyazı HTTP 504/)
  assert.match(tv.text(), /p\.aniziumserver\.site failed/)
  assert.doesNotMatch(tv.text(), /gizli|0123abcd/)
  tv.d.clear()
  assert.equal(tv.text(), '')
})

test("Anizium's own message, such as a wrong password, opens no box", () => {
  const tv = setup()
  tv.request('/tv/api/user/login', {status:401, responseJSON:{msg:'Şifre yanlış'}})
  tv.d.show()
  assert.equal(tv.text(), '')
})

test('unexpected code errors stay visible on old TVs, and on new ones only if nothing opened', () => {
  const error = Object.assign(Error('x is not a function'), {stack:'draw@http://127.0.0.1:18420/tv/tv-remote.js:12:3'})
  for (const [options, visible] of [[{started:true}, true], [{fetch() {}, started:true}, false], [{fetch() {}}, true]]) {
    const tv = setup(options)
    tv.window.onerror('x', 'file', 1, 1, error)
    assert.equal(/x is not a function @ tv-remote\.js:12:3/.test(tv.text()), visible)
    tv.d.clear()
    assert.equal(!!tv.text(), visible)
  }
})

test('the box closes by itself after ten seconds', () => {
  const tv = setup()
  tv.window.onerror('x is not a function', 'file', 1)
  assert.match(tv.text(), /x is not a function/)
  assert.equal(tv.expire().ms, 10000)
  tv.expire().fn()
  assert.equal(tv.text(), '')
})
