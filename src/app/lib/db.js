/**
 * db loader
 * Provides electron-related environment to nedb/sqlite modules
 */

const { appPath, defaultUserName } = require('../common/app-props')
const { safeEncrypt, safeDecrypt } = require('./safe-storage')

const riftMode = process.env.RIFTTERM_VAULT === '1'
const vault = riftMode ? require('./rift-vault-instance') : null
const encOpts = riftMode
  ? { enc: (text, context) => vault.encrypt(text, context), dec: (text, context) => vault.decrypt(text, context), vaultMode: true, legacyDecrypt: safeDecrypt }
  : { enc: safeEncrypt, dec: safeDecrypt }
if (riftMode && Number(process.versions.node.split('.')[0]) < 22) throw new Error('RiftTerm vault requires SQLite support in Node 22 or newer.')

if (process.versions.node < '22.0.0') {
  const { createDb } = require('./nedb')
  module.exports = createDb(appPath, defaultUserName, encOpts)
} else {
  const { createDb } = require('./sqlite')
  module.exports = createDb(appPath, defaultUserName, encOpts)
}
