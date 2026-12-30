const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../service/tv/catalog.js'), 'utf8')

// Drive the same buttons and rows as the TV without changing a real profile.
async function catalog({time=960.25, watched=true, earlier=false, number=2, seasons, movie=false, nextTime, offset=0} = {}) {
  const data = {ID:'show', name:'Test', type:movie ? 'movie' : 'series', run_time:24,
    seasons:movie ? [] : seasons || [{number:1, episodes:[{number:1}, {number:2, next_episode:'00:20:00'}, {number:3}]}]}
  const position = movie ? {time} : {season:1, episode:number, time}
  const history = [position]
  if (nextTime) history.push({season:1, episode:number + 1, time:nextTime})
  const replies = {
    '/user/get':{data:{ID:'user', profiles:[{ID:'profile'}], premium:true}},
    '/page/home':{},
    '/page/keep-watching':{data:[{...data, ...position}]},
    '/page/last-added-episodes':{page:{data:[{...data, season:1, episode:number}]}},
    '/anime/get':{data},
    '/anime/user-details':{
      keep_watching:movie ? position : {episodes:history},
      watched:watched ? {episodes:[{season:'1', episode:String(number)}, ...(earlier ? [{season:1, episode:1}] : [])]} : null
    },
    '/anime/keep-watching/save':{}
  }
  for (let i=0; i<offset; i++) {
    replies['/page/keep-watching'].data.unshift({ID:'movie-' + i, type:'movie', name:'Film'})
  }
  const tv = {requests:[]}
  let pending
  const UI = {
    action:(label, run) => ({label, run}),
    actions:(items, type='actions', c=0) => ({items, type, c}),
    rail:(label, items, run, c=0) => ({label, items, run, c, type:'rail'}),
    load(work, done) { pending = Promise.resolve(work()).then(done) },
    toast(label) { tv.message = label },
    show(page) { tv.page = page },
    current:() => tv.page,
    draw() {}
  }
  vm.runInNewContext(source, {
    window:{aniziumRequest:async ({link}) => {
      tv.requests.push(link)
      return {success:true, ...replies[link]}
    }},
    localStorage:{getItem:key => key === 'user_profile' ? 'profile' : 'session'},
    $:{ajaxSetup() {}}, UI, Cinema:{start:job => { tv.job = job }}
  })
  await pending
  await pending
  tv.preview = async () => tv.page.rows[2].items[0]
  tv.button = async () => { tv.page.rows[1].items[0].run(); await pending }
  tv.tile = async () => { const r = tv.page.rows[2]; r.run(r.items[0]); await pending }
  tv.details = async () => { tv.page.rows[1].items[1].run(); await pending }
  return tv
}

test('continue card and hero preview the exact episode OK opens, without changing the history', async () => {
  const tv = await catalog()
  const preview = tv.preview()
  await tv.button()
  const tile = await preview
  assert.equal(tile.meta, '1. Sezon    3. Bölüm')
  assert.equal(tv.page.hero.meta, tile.meta)
  assert.equal(tile.progress, 0)
  assert.equal(tile.data.episode, 2)
  assert.equal(tv.job.params.episode, 3)
  assert.equal(tv.page.rows[3].items[0].meta, '1. Sezon    2. Bölüm')
  assert.equal(tv.requests.filter(x => x === '/anime/get').length, 1)
  assert.equal(tv.requests.filter(x => x === '/anime/user-details').length, 1)
})

test('returning from playback keeps the selected title and preview beyond the first visible cards', async () => {
  const tv = await catalog({offset:7})
  const row = tv.page.rows[2]
  row.c = 7
  row.run(row.items[7])
  await new Promise(resolve => setImmediate(resolve))
  tv.job.exit()
  const selected = tv.page.rows[2].items[7]
  assert.equal(tv.page.hero.name, selected.label)
  assert.equal(tv.page.hero.meta, '1. Sezon    3. Bölüm')
  await tv.button()
  assert.equal(tv.job.params.episode, 3)
})

test('both continue controls advance one watched episode without carrying over its time', async () => {
  for (const method of ['button','tile']) {
    const tv = await catalog()
    await tv[method]()
    assert.equal(tv.job.params.episode, 3)
    assert.equal(tv.job.params.set_time, undefined)
  }
})

test('unfinished episode resumes until the credits marker, then continues to the next bookmark', async () => {
  const tv = await catalog({watched:false, nextTime:43})
  const before = await tv.preview()
  assert.equal(before.meta, '1. Sezon    2. Bölüm')
  assert.ok(before.progress > 60)
  await tv.button()
  assert.equal(tv.job.params.episode, 2)
  assert.equal(tv.job.params.set_time, '960.25')
  tv.job.save(1200, 1440)
  tv.job.exit()
  const after = await tv.preview()
  assert.equal(after.meta, '1. Sezon    3. Bölüm')
  assert.equal(tv.page.hero.meta, after.meta)
  assert.equal(after.progress, 100 * 43 / 1440)
  await tv.tile()
  assert.equal(tv.job.params.episode, 3)
  assert.equal(tv.job.params.set_time, '43')
})

test('season boundary uses the next available episode in numeric order', async () => {
  const tv = await catalog({seasons:[
    {number:2, episodes:[{number:5}, {number:1}]},
    {number:1, episodes:[{number:2}]}
  ]})
  assert.equal((await tv.preview()).meta, '2. Sezon    1. Bölüm')
  await tv.button()
  assert.equal(tv.job.params.season, 2)
  assert.equal(tv.job.params.episode, 1)
})

test('details selects the next episode, but direct selection can replay the completed one', async () => {
  const tv = await catalog()
  await tv.details()
  const row = tv.page.rows[1]
  assert.equal(row.items[row.c].data.episode, 3)
  row.run(row.items[1])
  assert.equal(tv.job.params.episode, 2)
  assert.equal(tv.job.params.set_time, undefined)
})

test('a fully watched series disappears without deleting history or losing the fallback hero', async () => {
  const tv = await catalog({earlier:true, seasons:[{number:1, episodes:[{number:1}, {number:2}]}]})
  assert.equal(tv.page.rows[2].label, 'Son Eklenen Bölümler')
  assert.equal(tv.page.rows[1].items[0].label, 'Oynat')
  assert.ok(!tv.requests.includes('/anime/keep-watching/save'))
  await tv.details()
  assert.equal(tv.page.rows[0].items[0].label, 'Tekrar Oynat')
})

test('closing the last episode removes its card and keeps the next title focused', async () => {
  const tv = await catalog({earlier:true, offset:1})
  const row = tv.page.rows[2]
  row.c = 1
  row.run(row.items[1])
  await new Promise(resolve => setImmediate(resolve))
  tv.job.save(1440, 1440)
  tv.job.exit()
  assert.equal(tv.page.rows[2].items.length, 1)
  assert.equal(tv.page.rows[2].c, 0)
  assert.equal(tv.page.hero.name, 'Film')
})

test('watching the finale early still offers a missed episode', async () => {
  const tv = await catalog({number:3})
  assert.equal((await tv.preview()).meta, '1. Sezon    1. Bölüm')
  await tv.tile()
  assert.equal(tv.job.params.episode, 1)
})

test('a movie keeps its own resume time', async () => {
  const tv = await catalog({movie:true, time:1424})
  assert.equal((await tv.preview()).meta, '')
  assert.ok(!tv.requests.includes('/anime/get'))
  await tv.button()
  assert.equal(tv.job.params.episode, undefined)
  assert.equal(tv.job.params.set_time, '1424')
})
