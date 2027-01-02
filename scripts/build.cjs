// Stage an explicit set of runtime files. Never package a working directory,
// device settings or a developer's local copies of browser scripts.
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const esbuild = require('esbuild')
const babel = require('@babel/core')
const css = require('lightningcss')
const acorn = require('acorn')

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

// webOS 1 and 2 use WebKit from 2013 and 2014, so every TV gets the same ES5.
function es5(code) {
  return babel.transformSync(code, {
    babelrc:false, configFile:false, sourceType:'script', comments:false,
    presets:[[require.resolve('@babel/preset-env'), {targets:{safari:'7'}, modules:false}]]
  }).code
}
function script(file, code) {
  acorn.parse(code, {ecmaVersion:5})
  write(file, code)
}

function stageApp() {
  const files = [
    'app/appinfo.json', 'app/assets/favicon.png',
    'app/icon.png', 'app/largeIcon.png', 'app/splash.png',
    'service/package.json', 'service/services.json', 'service/ca.json', 'service/tv/shell.html'
  ]
  for (const file of files) write(file, fs.readFileSync(file))
  write('app/index.html', read('app/index.html').replace(/__VERSION__/g, version))
  script('service/tv/diagnostics.js', read('service/tv/diagnostics.js').replace('__VERSION__', version))
  for (const name of ['service', 'net', 'provider', 'media', 'source', 'api']) {
    script('service/' + name + '.js', read('service/' + name + '.js'))
  }
  for (const name of ['catalog', 'player', 'tv-remote', 'thumbnails', 'thumbnail-worker']) {
    script('service/tv/' + name + '.js', es5(read('service/tv/' + name + '.js')))
  }
  script('service/tv/polyfills.js', esbuild.buildSync({
    entryPoints:['service/tv/polyfills.js'], bundle:true, format:'iife', target:'es5',
    minify:true, legalComments:'inline', write:false
  }).outputFiles[0].text)
  script('service/tv/vendor/jquery.min.js', read('node_modules/jquery/dist/jquery.min.js'))
  write('service/tv/tv-style.css', css.transform({
    filename:'tv-style.css', code:fs.readFileSync('service/tv/tv-style.css'),
    minify:true, targets:{safari:7 << 16, chrome:38 << 16}
  }).code)
}

function build() {
  stageApp()
  write('app/LICENSE.txt', read('LICENSE'))
  const notices = [read('THIRD_PARTY.md')]
  for (const name of ['jquery', 'core-js', '@babel/core']) {
    const base = 'node_modules/' + name + '/'
    notices.push(name + ' ' + JSON.parse(read(base + 'package.json')).version,
      read(base + (name === 'jquery' ? 'LICENSE.txt' : 'LICENSE')))
  }
  write('app/NOTICES.txt', notices.join('\n\n'))
  fs.mkdirSync('dist', {recursive:true})
  execFileSync(process.execPath, [require.resolve('@webos-tools/cli/bin/ares-package.js'),
    '--no-minify', path.join(stage, 'app'), path.join(stage, 'service'), '-o', path.join(root, 'dist')], {stdio:'inherit'})
}

try {
  build()
} finally {
  // Only the temporary directory created by this invocation.
  if (path.dirname(stage) === root && path.basename(stage).startsWith('build-')) {
    fs.rmSync(stage, {recursive:true, force:true})
  }
}
