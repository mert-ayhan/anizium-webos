// A separate live compatibility check. No TV, user session or credentials.
const acorn = require('acorn')
const net = require('../service/net')
const provider = require('../service/provider')
const source = require('../service/source')

function report(name, check) {
  return (error, ...rest) => {
    try {
      if (error) throw error
      check(...rest)
      console.log(name + ' verified')
    } catch (e) {
      console.error(name + ': ' + e.message)
      process.exitCode = 1
    }
  }
}

provider(report('Request client', code => acorn.parse(code, {ecmaVersion:5})))
net.get('https://x.anizium.co/embed?id=1&plan=1&skin=art&server=1&site=main&lang=tr', {Referer:'http://127.0.0.1:18420/'}, 262144,
  report('Embed page', (status, html) => source.parse(html)))
