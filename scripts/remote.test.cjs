const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const source = fs.readFileSync(path.join(__dirname, '../service/tv/tv-remote.js'), 'utf8')

// Only what a page with a field and a button touches.
function node(tagName = 'DIV') {
  return {
    tagName:tagName.toUpperCase(), style:{}, children:[], classList:{add() {}, remove() {}, toggle() {}},
    offsetTop:0, clientWidth:1280, clientHeight:720, scrollHeight:720,
    appendChild(child) { this.children.push(child) }, setAttribute() {}, addEventListener() {},
    focus() { this.onfocus() }, blur() { this.onblur() },
    set textContent(text) { this.children = [] }
  }
}

function setup() {
  let press
  const elements = {screen:node(), notice:node(), busy:node()}
  const ui = vm.runInNewContext(source + '\nUI', {
    document:{getElementById:id => elements[id], createElement:node},
    window:{addEventListener(name, fn) { if (name === 'keydown') press = fn }},
    Diagnostics:{watch() {}, note() {}, show() {}, clear() {}}, Cinema:{active:() => false},
    Thumbnails:{schedule() {}, add() {}}, $:{}, setTimeout() {}, clearTimeout() {}
  })
  const key = keyCode => press({keyCode, preventDefault() {}, stopImmediatePropagation() {}})
  return {ui, key}
}

test('OK repeats the button that was clicked while a field was being edited', () => {
  const {ui, key} = setup()
  const runs = []
  const field = ui.field('Şifre', 'password', () => runs.push('field'))
  const buttons = ui.actions([ui.action('Giriş Yap', () => runs.push('button'))])
  ui.show({rows:[field, buttons]}, 'root')
  const input = field.node.children[0], button = buttons.node.children[0]
  input.focus()
  key(13)
  assert.deepEqual(runs, ['field'])
  input.focus()
  button.onclick({currentTarget:button})
  key(13)
  assert.deepEqual(runs, ['field', 'button', 'button'])
})
