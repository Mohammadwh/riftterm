/**
 * app entry
 */
const { dialog } = require('electron')
const log = require('./common/log')
const { packInfo } = require('./common/runtime-constants')
const appName = packInfo.productName || packInfo.name
const { createApp } = require('./lib/create-app')
const globalState = require('./lib/glob-state')

globalState.set('initTime', Date.now())

log.debug(appName + ' start')

// createApp() is async, so anything thrown inside it (a failed require, an
// unreadable config, a bad platform integration) used to surface only as an
// UnhandledPromiseRejection while the app silently never opened a window.
// Fail loudly instead, so the next one of these is diagnosable from the message.
const app = createApp().catch((err) => {
  log.error('Failed to start ' + appName + ':', err)
  try {
    dialog.showErrorBox(
      appName,
      `Failed to start ${appName}:\n\n${err?.stack || err}`
    )
  } catch (_) {}
  process.exit(1)
})
globalState.set('app', app)
