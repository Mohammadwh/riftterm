const { BrowserWindow, dialog } = require('electron')
const vault = require('./rift-vault-instance')
const { readBackup, writeBackup } = require('./rift-vault')
const globalState = require('./glob-state')

let busy = false
async function operation (fn) {
  if (process.env.RIFTTERM_VAULT !== '1' || !vault.key) throw new Error('Vault is locked.')
  if (busy) throw new Error('Another vault operation is in progress.')
  busy = true
  try { return await fn() } finally { busy = false }
}
function kindName (kind) {
  if (!['passwords', 'sessions'].includes(kind)) throw new Error('Unknown backup type.')
  return kind === 'passwords' ? 'RiftTerm passwords' : 'RiftTerm sessions'
}
const extension = kind => kind === 'passwords' ? 'riftpass' : 'riftsessions'
function parent () {
  const win = globalState.get('win')
  if (!(win instanceof BrowserWindow) || win.isDestroyed()) throw new Error('Application window is unavailable.')
  return win
}
exports.riftVerifyMaster = password => operation(() => vault.verify(password))
exports.riftChangeMaster = (current, password, confirmation) => operation(() => vault.change(current, password, confirmation, require('./rift-system-key')))
exports.riftExportBackup = (kind, payload, master, password, confirmation) => operation(async () => {
  const title = kindName(kind)
  await vault.verify(master)
  if (password !== confirmation || typeof password !== 'string' || password.length < 12) throw new Error('Enter matching backup passwords of at least 12 characters.')
  const ext = extension(kind)
  const result = await dialog.showSaveDialog(parent(), {
    title: 'Export ' + title,
    defaultPath: 'riftterm-' + kind + '.' + ext,
    filters: [{ name: title, extensions: [ext] }],
    properties: ['showOverwriteConfirmation', 'createDirectory', 'dontAddToRecent']
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  await writeBackup(result.filePath, kind, payload, password, confirmation)
  return { ok: true }
})
exports.riftImportBackup = (kind, master, password) => operation(async () => {
  const title = kindName(kind)
  await vault.verify(master)
  const result = await dialog.showOpenDialog(parent(), {
    title: 'Import ' + title,
    filters: [{ name: title, extensions: [extension(kind)] }],
    properties: ['openFile', 'dontAddToRecent']
  })
  if (result.canceled || !result.filePaths.length) return { canceled: true }
  return { ok: true, payload: await readBackup(result.filePaths[0], kind, password) }
})
