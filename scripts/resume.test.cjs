const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '../service/tv/player.js'), 'utf8')

// Run the TV controller with a synthetic video clock. A seek request and the
// time eventually reported by webOS are deliberately independent.
function setup(position) {
  const saves = [], seeks = []
  const node = () => ({
    style:{}, parentNode:{}, hidden:true, classList:{add() {}, remove() {}, toggle() {}},
    remove() {}, insertBefore() {}
  })
  const elements = {cinema:node(), screen:node()}
  const video = new EventTarget()
  let seconds = 0, interval, iframe
  Object.assign(video, {
    readyState:4, duration:1440, muted:false, paused:true,
    play() { this.paused = false; return Promise.resolve() },
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  })
  Object.defineProperty(video, 'currentTime', {
    get: () => seconds,
    set: time => { seeks.push(time) }
  })
  const document = Object.assign(new EventTarget(), {
    getElementById: id => elements[id],
    createElement: () => iframe = {
      ...node(), contentWindow:{},
      contentDocument:{documentElement:node(), getElementById:() => null, querySelector:() => video}
    }
  })
  const cinema = vm.runInNewContext(source + '\nCinema', {
    document, window:new EventTarget(), localStorage:{getItem:() => '1'},
    UI:{el:node, button:node}, Thumbnails:{sync() {}},
    setInterval(fn) { interval = fn }, clearInterval() {}, setTimeout() {}, clearTimeout() {}
  })
  cinema.start({params:{set_time:position}, save:x => saves.push(x), exit() {}})
  interval()
  return {
    saves, seeks, video, frame:() => iframe, back:() => cinema.key(461, true),
    tick(time, event = 'timeupdate') {
      seconds = time
      video.dispatchEvent(new Event(event))
    }
  }
}

test('webOS MP4 waits for the saved time after an ignored seek and an earlier keyframe', () => {
  const tv = setup('720.5')
  tv.tick(0, 'playing')
  assert.deepEqual(tv.seeks, [])
  tv.tick(.11)
  assert.deepEqual(tv.seeks, [720.5])
  tv.tick(720.5)
  tv.tick(720.5, 'seeked')
  tv.tick(716.25, 'playing')
  assert.equal(tv.video.muted, true)
  tv.tick(720.4)
  assert.equal(tv.video.muted, false)
  tv.tick(725)
  tv.video.pause()
  assert.deepEqual(tv.saves, [725])
  tv.back()
  assert.deepEqual(tv.saves, [725])
  assert.deepEqual(tv.seeks, [720.5])
})

test('a successful embed seek is not repeated after playback or manual rewind', () => {
  const tv = setup('531')
  tv.tick(531.05, 'playing')
  assert.equal(tv.video.muted, false)
  tv.tick(12, 'seeked')
  tv.tick(13)
  tv.back()
  assert.deepEqual(tv.seeks, [])
  assert.deepEqual(tv.saves, [13])
})

test('a failed start and Back during resume cannot overwrite the bookmark', () => {
  const tv = setup('420')
  tv.tick(0, 'playing')
  tv.tick(2)
  tv.frame().failed('error')
  assert.equal(tv.frame().options.server, '2')
  assert.equal(tv.frame().options.set_time, '420')
  tv.back()
  assert.deepEqual(tv.saves, [])
})

test('a new episode plays normally and a paused seek saves its final position', () => {
  const tv = setup()
  tv.tick(0, 'playing')
  tv.tick(14)
  tv.video.pause()
  tv.tick(42, 'seeked')
  tv.back()
  assert.equal(tv.video.muted, false)
  assert.deepEqual(tv.seeks, [])
  assert.deepEqual(tv.saves, [14, 42])
})

test('a source replaced mid-episode returns to its position before anything is saved', () => {
  const tv = setup()
  tv.tick(0, 'playing')
  tv.tick(300.5)
  // The embed reports the old position while webOS loads the new source.
  tv.tick(300.5, 'loadstart')
  assert.equal(tv.video.muted, true)
  tv.tick(0, 'playing')
  tv.tick(.2)
  assert.deepEqual(tv.seeks, [300.5])
  tv.video.pause()
  assert.deepEqual(tv.saves, [])
  tv.video.paused = false
  tv.tick(300.4)
  assert.equal(tv.video.muted, false)
  tv.tick(310)
  tv.back()
  assert.deepEqual(tv.saves, [310])
})

test('a source replaced while paused resumes only when the viewer presses OK', () => {
  const tv = setup()
  tv.tick(0, 'playing')
  tv.tick(90)
  tv.video.pause()
  tv.tick(90, 'loadstart')
  tv.back()
  assert.deepEqual(tv.seeks, [])
  assert.deepEqual(tv.saves, [90])
})
