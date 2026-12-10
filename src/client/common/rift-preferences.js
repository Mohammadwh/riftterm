// Desktop-only RiftTerm preferences. Keep connection profiles and the
// upstream configuration database unchanged; store only explicit UI choices.
export const toolbarButtonNames = [
  'Session', 'Terminal', 'Sessions', 'History', 'Import', 'View', 'Split',
  'MultiExec', 'Tunneling', 'Transfers', 'Commands', 'Info', 'Monitor',
  'Find', 'Theme', 'Settings', 'Help'
]
export const requiredToolbarButtons = ['Session', 'Settings']
export const classicOptionKeys = ['fontFamily', 'fontSize', 'cursorStyle', 'cursorBlink']
export function normalizeRiftPreferences (value = {}) {
  const hidden = Array.isArray(value?.hiddenToolbar) ? value.hiddenToolbar : []
  const overrides = value?.classicOverrides || {}
  const classicOverrides = {}
  if (typeof overrides.fontFamily === 'string' && overrides.fontFamily.trim()) classicOverrides.fontFamily = overrides.fontFamily
  if (Number.isFinite(overrides.fontSize) && overrides.fontSize >= 5 && overrides.fontSize <= 48) classicOverrides.fontSize = overrides.fontSize
  if (['block', 'underline', 'bar'].includes(overrides.cursorStyle)) classicOverrides.cursorStyle = overrides.cursorStyle
  if (typeof overrides.cursorBlink === 'boolean') classicOverrides.cursorBlink = overrides.cursorBlink
  return {
    hiddenToolbar: toolbarButtonNames.filter(name => hidden.includes(name) && !requiredToolbarButtons.includes(name)),
    toolbarLabels: value?.toolbarLabels !== false,
    toolbarCompact: value?.toolbarCompact === true,
    showTabNumbers: value?.showTabNumbers === true,
    sshAutoBrowser: value?.sshAutoBrowser !== false,
    sshDefaultSftp: value?.sshDefaultSftp !== false,
    sshDefaultX11: value?.sshDefaultX11 === true,
    sshDefaultUser: typeof value?.sshDefaultUser === 'string' ? value.sshDefaultUser : '',
    classicOverrides
  }
}
