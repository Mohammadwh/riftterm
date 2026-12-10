// Workbench desktop entry: isolate the profile before upstream modules load.
const { app } = require('electron')
const { mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')

const profile = resolve(process.env.WORKBENCH_PROFILE || join(app.getPath('appData'), 'electerm-workbench'))
app.setName('electerm-workbench')
for (const [key, name] of [['appData', 'legacy'], ['userData', 'chromium'], ['sessionData', 'sessions']]) {
  const dir = join(profile, name)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  app.setPath(key, dir)
}
process.env.RIFTTERM_VAULT = '1'
process.env.DATA_PATH = join(profile, 'data')
mkdirSync(process.env.DATA_PATH, { recursive: true, mode: 0o700 })
require('./app.js')
