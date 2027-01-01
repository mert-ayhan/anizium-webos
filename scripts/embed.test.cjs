const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../service/tv/embed-init.js'), 'utf8')
const local = 'http://127.0.0.1:18420'
const cdn = name => 'https://p.aniziumserver.site/' + name

// Boot the adapter with a synthetic embed. The provider's script is never loaded.
async function boot(refresh) {
  const posts = [], refreshed = []
  let client, played
  const host = {options:{id:'1'}, failed(text) { throw Error(text) }}
  const icon = {getAttribute:() => 'key', setAttribute() {}}
  const window = {
    frameElement:host, addEventListener() {},
    artPlayer:data => { played = data }
  }
  const replies = {
    async '/tv/media'(options) {
      const body = JSON.parse(options.body)
      posts.push(body)
      return {ok:true, json:async () => body.links.map((_, i) => '/tv/media/' + posts.length + '/' + i + '.m3u8')}
    }
  }
  const context = {
    window, parent:{UIKey() {}}, location:{origin:local}, URL, URLSearchParams, setTimeout,
    localStorage:{setItem() {}},
    document:{
      addEventListener() {}, querySelector:() => icon, createElement:() => client = {},
      head:{appendChild() {}}
    },
    DOMParser:class { parseFromString() { return {querySelector:() => icon, scripts:[{textContent:'_ = "ab"'}]} } },
    fetch:async (url, options) => replies[url] ? replies[url](options) :
      {ok:true, url:'https://x.anizium.co/embed', text:async () => ''}
  }
  vm.runInNewContext(source, context)
  await new Promise(resolve => setImmediate(resolve))
  window._ = {refreshSources:async url => { refreshed.push(url); return refresh }}
  client.onload()
  await window.artPlayer({groups:[{items:[{link:cdn('first.m3u8')}, {link:'https://example.com/direct.mp4'}]}]})
  return {window, host, posts, refreshed, links:() => played.groups[0].items.map(x => x.link)}
}

test('sources refreshed after a stall keep using the TV relay', async () => {
  const fresh = {success:true, groups:[{items:[{link:cdn('second.m3u8')}]}]}
  const tv = await boot(fresh)
  const [current, direct] = tv.links()
  assert.equal(current, local + '/tv/media/1/0.m3u8')
  assert.equal(direct, 'https://example.com/direct.mp4')
  const result = await tv.window._.refreshSources(current)
  // The provider excludes the failed host by name, so it needs the real one.
  assert.deepEqual(tv.refreshed, [cdn('first.m3u8')])
  assert.equal(result.groups[0].items[0].link, local + '/tv/media/2/0.m3u8')
  assert.deepEqual(tv.posts[1], {embed:'https://x.anizium.co', links:[cdn('second.m3u8')], keep:'/tv/media/1/0.m3u8'})
  assert.equal(tv.host.mediaPath, '/tv/media/2/0.m3u8')
})

test('an unavailable refresh leaves the current source in place', async () => {
  const tv = await boot(null)
  assert.equal(await tv.window._.refreshSources(tv.links()[0]), null)
  assert.equal(tv.posts.length, 1)
  assert.equal(tv.host.mediaPath, '/tv/media/1/0.m3u8')
})
