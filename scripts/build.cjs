// Stage an explicit set of runtime files. Never package a working directory,
// device settings or a developer's local copies of browser scripts.
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const esbuild = require('esbuild')

const root = path.resolve(__dirname, '..')
process.chdir(root)
const version = require('../package.json').version
if (version !== require('../app/appinfo.json').version || version !== require('../service/package.json').version) {
  throw Error('Package, app and service versions must match')
}
const stage = fs.mkdtempSync(path.join(root, 'build-'))
function write(file, bytes) {
  const output = path.join(stage, file)
  fs.mkdirSync(path.dirname(output), {recursive:true})
  fs.writeFileSync(output, bytes)
}
const read = file => fs.readFileSync(file, 'utf8')

function build() {
  const files = [
    'app/appinfo.json', 'app/index.html', 'app/assets/favicon.png',
    'app/icon.png', 'app/largeIcon.png', 'app/splash.png',
    'service/package.json', 'service/services.json', 'service/service.js', 'service/media.js',
    ...['catalog.js', 'embed-init.js', 'player.html', 'player.js', 'polyfills.js', 'shell.html',
      'thumbnail-worker.js', 'thumbnails.js', 'tv-remote.js', 'tv-style.css'].map(f => 'service/tv/' + f)
  ]
  for (const file of files) write(file, fs.readFileSync(file))
  const vendor = 'service/tv/vendor/'
  write(vendor + 'jquery.min.js', read('node_modules/jquery/dist/jquery.min.js'))
  for (const [output, file] of [['art.js', 'artplayer/dist/artplayer.js'], ['hls.js', 'hls.js/dist/hls.min.js']]) {
    const compiled = esbuild.transformSync(read('node_modules/' + file), {
      target:'chrome79', minify:true, legalComments:'inline'
    })
    write(vendor + output, compiled.code)
  }
  const provider = esbuild.buildSync({
    entryPoints:['service/provider.js'], platform:'node', target:'node8.12',
    format:'cjs', bundle:true, minify:true, legalComments:'inline', write:false
  })
  write('service/provider.js', provider.outputFiles[0].contents)
  write('app/LICENSE.txt', read('LICENSE'))
  const notices = [read('THIRD_PARTY.md'),
    read('LICENSE').replace('2026 Anizium for webOS contributors', '2017-2026 Harvey Zhao (Artplayer)')]
  for (const name of ['jquery', 'hls.js', 'sucrase', 'lines-and-columns', '@jridgewell/gen-mapping',
    '@jridgewell/sourcemap-codec', '@jridgewell/resolve-uri', '@jridgewell/trace-mapping', 'ts-interface-checker']) {
    const base = 'node_modules/' + name + '/'
    notices.push(name + ' ' + JSON.parse(read(base + 'package.json')).version,
      read(base + (name === 'jquery' ? 'LICENSE.txt' : 'LICENSE')))
  }
  write('app/NOTICES.txt', notices.join('\n\n'))
  fs.mkdirSync('dist', {recursive:true})
  execFileSync(process.execPath, [require.resolve('@webos-tools/cli/bin/ares-package.js'),
    path.join(stage, 'app'), path.join(stage, 'service'), '-o', path.join(root, 'dist')], {stdio:'inherit'})
}

try {
  build()
} finally {
  // Only the temporary directory created by this invocation.
  if (path.dirname(stage) === root && path.basename(stage).startsWith('build-')) {
    fs.rmSync(stage, {recursive:true, force:true})
  }
}
