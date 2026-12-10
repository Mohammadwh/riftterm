// Never accept Electron's Linux basic_text fallback for automatic unlock.
// The master password is not stored here; only the random profile data key
// is wrapped by the operating system's credential storage.
const { safeStorage } = require('electron')
const allowedLinux = new Set(['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'])

function available () {
  try {
    return safeStorage.isEncryptionAvailable() &&
      (process.platform !== 'linux' || allowedLinux.has(safeStorage.getSelectedStorageBackend()))
  } catch { return false }
}

module.exports = {
  available,
  seal (text) {
    if (!available()) throw new Error('Secure system keyring is unavailable.')
    return safeStorage.encryptString(text).toString('base64')
  },
  open (encoded) {
    if (!available()) throw new Error('Secure system keyring is unavailable.')
    if (typeof encoded !== 'string' || encoded.length > 16384 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('Invalid system-protected key.')
    const bytes = Buffer.from(encoded, 'base64')
    if (bytes.toString('base64') !== encoded) throw new Error('Invalid system-protected key.')
    return safeStorage.decryptString(bytes)
  }
}
