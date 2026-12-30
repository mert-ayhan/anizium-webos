// A separate live compatibility check. No TV, user session or credentials.
const acorn = require('acorn')
const provider = require('../service/provider')

Promise.all(['client', 'embed'].map(async name => {
  const source = await provider(name)
  acorn.parse(source, {ecmaVersion: 2019})
  console.log(name + ' verified for webOS 6')
})).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
